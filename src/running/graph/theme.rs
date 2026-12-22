//! Terminal themes are data only. Never emit escape sequences from a user file.
use serde_json::{Value, json};
use std::{env, fs, io, path::PathBuf};

pub const CANVAS: u8 = 0;
pub const PANEL: u8 = 1;
pub const CARD: u8 = 2;
pub const FOCUS: u8 = 3;
pub const DOT: u8 = 4;
pub const DIM: u8 = 5;
pub const INK: u8 = 6;
pub const ACCENT: u8 = 7;
pub const STEP: u8 = 8;
pub const GROUP: u8 = 9;
pub const CODE: u8 = 10;
pub const AGENT: u8 = 11;
pub const WAIT: u8 = 12;
pub const OK: u8 = 13;
pub const ERROR: u8 = 14;
pub const WIRE: u8 = 15;
const KEYS: [&str; 16] = [
    "canvas", "panel", "card", "focus", "grid", "muted", "text", "accent", "step", "group", "code", "agent", "waiting",
    "success", "error", "wire",
];
const BUILTINS: [(&str, [u32; 16]); 4] = [
    (
        "crt",
        [
            0x030b08, 0x0a2018, 0x092019, 0x124731, 0x194736, 0x81b59b, 0xd4ffe3, 0x61ff9d, 0x92ebb0, 0x64ffd4,
            0x70dfbd, 0xa4f88e, 0xffd27a, 0x58ff8c, 0xff8782, 0x55a280,
        ],
    ),
    (
        "glass",
        [
            0x07060d, 0x151220, 0x181623, 0x342654, 0x3a3155, 0xab9ac7, 0xf1edff, 0xc59bff, 0xbbaafa, 0x66f5e2,
            0x78bcff, 0xf1a2ff, 0xffd767, 0x65ffaf, 0xff809c, 0x877cab,
        ],
    ),
    (
        "draft",
        [
            0xeeeade, 0xe0dbce, 0xfbf8ee, 0xcbdde6, 0xc8c4b7, 0x665f56, 0x242323, 0x264b7f, 0x343536, 0x17645c,
            0x2b548c, 0x604782, 0x975200, 0x126237, 0xa02e2e, 0x666664,
        ],
    ),
    (
        "amber",
        [
            0x110a04, 0x291909, 0x241506, 0x553308, 0x53350f, 0xc39960, 0xffebbd, 0xffc347, 0xffda82, 0xffad63,
            0xf0ce8b, 0xffe6ae, 0xffb22f, 0xcaff82, 0xff8372, 0xb28548,
        ],
    ),
];

fn folder() -> io::Result<PathBuf> {
    let base = if cfg!(windows) {
        env::var_os("APPDATA").map(PathBuf::from)
    } else {
        env::var_os("XDG_CONFIG_HOME").map(PathBuf::from)
    };
    base.filter(|p| p.is_absolute())
        .or_else(|| env::home_dir().map(|p| p.join(".config")))
        .map(|p| p.join("braki").join("themes"))
        .ok_or_else(|| io::Error::other("no user configuration directory"))
}

fn valid(name: &str) -> bool {
    !name.is_empty()
        && name != "new"
        && name.len() <= 32
        && name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'-' | b'_'))
}
fn builtin(name: &str) -> Option<[u32; 16]> {
    BUILTINS.iter().find(|x| x.0 == name).map(|x| x.1)
}
fn names() -> Vec<String> {
    let mut names = BUILTINS.iter().map(|x| x.0.to_owned()).collect::<Vec<_>>();
    if let Ok(dir) = folder().and_then(fs::read_dir) {
        for entry in dir.flatten() {
            let file = entry.file_name();
            if let Some(id) = file.to_str().and_then(|s| s.strip_suffix(".json"))
                && valid(id)
                && builtin(id).is_none()
            {
                names.push(id.into())
            }
        }
    }
    names[BUILTINS.len()..].sort();
    names
}

struct Palette {
    colors: [u32; 16],
    pattern: String,
}
fn parse(s: &str) -> io::Result<Palette> {
    let data: Value = serde_json::from_str(s)?;
    let base = data.get("extends").map_or("crt", |v| v.as_str().unwrap_or(""));
    let mut colors = builtin(base).ok_or_else(|| io::Error::other("extends must name a built-in theme"))?;
    for (key, value) in data.as_object().ok_or_else(|| io::Error::other("expected a JSON object"))? {
        if matches!(key.as_str(), "extends" | "pattern") {
            continue;
        }
        let i = KEYS.iter().position(|k| *k == key).ok_or_else(|| io::Error::other("unknown theme color"))?;
        colors[i] = value
            .as_str()
            .and_then(|v| v.strip_prefix('#'))
            .filter(|s| s.len() == 6 && s.bytes().all(|b| b.is_ascii_hexdigit()))
            .and_then(|s| u32::from_str_radix(s, 16).ok())
            .ok_or_else(|| io::Error::other(format!("use #RRGGBB for {}", KEYS[i])))?;
    }
    let pattern = data.get("pattern").map_or(
        match base {
            "draft" => "cross",
            "amber" => "none",
            _ => "dots",
        },
        |v| v.as_str().unwrap_or(""),
    );
    if !matches!(pattern, "cross" | "dots" | "none") {
        return Err(io::Error::other("pattern must be cross, dots or none"));
    }
    Ok(Palette { colors, pattern: pattern.into() })
}
fn load(name: &str) -> io::Result<Palette> {
    if builtin(name).is_some() {
        return parse(&json!({"extends": name}).to_string());
    }
    if !valid(name) {
        return Err(io::Error::other("use a lowercase theme name with letters, digits, underscores or hyphens"));
    }
    parse(&fs::read_to_string(folder()?.join(format!("{name}.json")))?)
}
fn saved() -> String {
    folder()
        .and_then(|dir| fs::read_to_string(dir.join("selected")))
        .ok()
        .filter(|s| valid(s))
        .unwrap_or_else(|| "crt".into())
}
fn save(name: &str) -> io::Result<()> {
    let dir = folder()?;
    fs::create_dir_all(&dir)?;
    fs::write(dir.join("selected"), name)
}

pub fn command(args: &[&str]) -> io::Result<()> {
    match args {
        [] => {
            println!("Themes in {}", folder()?.display());
            let selected = saved();
            for name in names() {
                println!("{} {name}", if name == selected { "▸" } else { " " })
            }
        }
        ["new", id] if valid(id) && builtin(id).is_none() => {
            use std::io::Write;
            let dir = folder()?;
            fs::create_dir_all(&dir)?;
            let path = dir.join(format!("{id}.json"));
            let source = load(&saved())?;
            let mut data = json!({"pattern":source.pattern});
            for (key, color) in KEYS.iter().zip(source.colors) {
                data[*key] = json!(format!("#{color:06x}"))
            }
            writeln!(fs::File::create_new(&path)?, "{data:#}")?;
            println!("Created {}\nEdit the colors and run braki theme {id}", path.display());
        }
        [id] if valid(id) => {
            load(id)?;
            save(id)?;
            println!("Selected {id}")
        }
        _ => return Err(io::Error::other("use braki theme, braki theme <name> or braki theme new <name>")),
    }
    Ok(())
}

pub struct Theme {
    rgb: Option<[u32; 16]>,
    pub mark: Option<char>,
    pub name: String,
    pub fg: Vec<String>,
    pub bg: Vec<String>,
}

impl Theme {
    // Blend in terminal cells. Indexed terminals retain the palette's solid surfaces.
    pub fn surface(&self, base: u8, (tint, amount): (u8, u8)) -> std::borrow::Cow<'_, str> {
        let solid = || std::borrow::Cow::Borrowed(self.bg[base as usize].as_str());
        let Some(colors) = self.rgb.filter(|_| amount != 0) else { return solid() };
        let [_, r, g, b] = colors[base as usize].to_be_bytes();
        let [tr, tg, tb] = if tint >= 16 {
            let n = tint - 16;
            [n / 36, n / 6 % 6, n % 6].map(|i| [0, 95, 135, 175, 215, 255][i as usize])
        } else {
            let [_, a, b, c] = colors[tint as usize].to_be_bytes();
            [a, b, c]
        };
        let blend = |v: u8, t: u8| (u16::from(v) * u16::from(100 - amount) + u16::from(t) * u16::from(amount)) / 100;
        std::borrow::Cow::Owned(format!("\x1b[48;2;{};{};{}m", blend(r, tr), blend(g, tg), blend(b, tb)))
    }
    pub fn current() -> Self {
        Self::open(&saved()).unwrap_or_else(|_| Self::open("crt").unwrap())
    }
    fn open(name: &str) -> io::Result<Self> {
        let Palette { colors, pattern } = load(name)?;
        let mark = match pattern.as_str() {
            "none" => None,
            "cross" => Some('┼'),
            _ => Some('·'),
        };
        let rgb = env::var_os("WT_SESSION").is_some()
            || env::var("COLORTERM").is_ok_and(|v| matches!(v.as_str(), "truecolor" | "24bit"));
        let [_, r, g, b] = colors[CARD as usize].to_be_bytes();
        let light = 3 * u16::from(r) + 6 * u16::from(g) + u16::from(b) > 1500;
        let make = |code| {
            (0..256)
                .map(|i| {
                    let [r, g, b] = if i < colors.len() {
                        let [_, r, g, b] = colors[i].to_be_bytes();
                        [r, g, b]
                    } else if code == 38 && light && i < 232 {
                        // Explicit node colors occupy the xterm cube. Retain
                        // their hue but lower the ink value on light paper.
                        let n = i - 16;
                        [n / 36, n / 6 % 6, n % 6].map(|v| [0, 31, 60, 82, 103, 121][v])
                    } else {
                        return format!("\x1b[{code};5;{i}m");
                    };
                    if rgb {
                        return format!("\x1b[{code};2;{r};{g};{b}m");
                    }
                    // The xterm cube skips from 0 to 95. Include its gray ramp for dark surfaces.
                    let level = |n| [0, 95, 135, 175, 215, 255][n as usize];
                    let index = (16..256)
                        .min_by_key(|&index| {
                            let n = index - 16;
                            let candidate = if n < 216 {
                                [level(n / 36), level(n / 6 % 6), level(n % 6)]
                            } else {
                                [8 + (n - 216) * 10; 3]
                            };
                            candidate.into_iter().zip([r, g, b]).map(|(a, b)| (a - i32::from(b)).pow(2)).sum::<i32>()
                        })
                        .unwrap();
                    format!("\x1b[{code};5;{index}m")
                })
                .collect()
        };
        Ok(Self { rgb: rgb.then_some(colors), name: name.into(), fg: make(38), bg: make(48), mark })
    }
}

pub struct Picker {
    names: Vec<String>,
    previous: String,
    pub message: String,
}

impl Picker {
    pub fn start(theme: &Theme) -> Self {
        Self { names: names(), previous: theme.name.clone(), message: String::new() }
    }
    pub fn input(&mut self, key: crossterm::event::KeyCode, theme: &mut Theme) -> bool {
        use crossterm::event::KeyCode::*;
        match key {
            Esc | Char('q') => {
                *theme = Theme::open(&self.previous).unwrap_or_else(|_| Theme::current());
                return true;
            }
            Enter => match save(&theme.name) {
                Ok(()) => return true,
                Err(_) => self.message = "Cannot save preference".into(),
            },
            Char('r') => match Theme::open(&theme.name) {
                Ok(next) => {
                    *theme = next;
                    self.message = "Reloaded".into();
                }
                Err(_) => self.message = "Cannot reload palette".into(),
            },
            Left | Right | Up | Down | Char('t') | Tab => {
                let n = self.names.len();
                let current = self.names.iter().position(|name| *name == theme.name).unwrap_or(0);
                let delta = if matches!(key, Left | Up) { n - 1 } else { 1 };
                for step in 1..=n {
                    let name = &self.names[(current + step * delta) % n];
                    if let Ok(next) = Theme::open(name) {
                        *theme = next;
                        self.message.clear();
                        break;
                    }
                }
            }
            _ => {}
        }
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn themes_inherit_roles_and_reject_invalid_colors() {
        let colors = parse(r##"{"extends":"glass","accent":"#abc123"}"##).unwrap();
        assert_eq!(colors.colors[ACCENT as usize], 0xabc123);
        assert_eq!(colors.colors[CANVAS as usize], builtin("glass").unwrap()[0]);
        assert!(parse(r#"{"text":"blue"}"#).is_err());
        assert!(!valid("../other"));
    }
}
