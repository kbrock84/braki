import { examples, imageUrl, limit } from './format.mjs';

const get = id => document.getElementById(id);
const source = get('source');
const example = get('example');
const dark = get('dark');
const error = get('error');
const image = get('diagram');
const url = get('url');
let pending;
let timer;
let blob;

function refresh() {
  clearTimeout(timer);
  pending?.abort();
  get('copy').disabled = true;
  get('open').removeAttribute('href');
  get('status').textContent = '';
  error.textContent = '';
  image.hidden = true;
  if (blob) URL.revokeObjectURL(blob);
  const link = imageUrl(location.origin, source.value, dark.ariaPressed === 'true');
  url.value = link;
  const size = new URL(link).href.length;
  get('count').textContent = size + ' / ' + limit + ' bytes';
  get('count').classList.toggle('over', size > limit);
  if (size > limit) {
    error.textContent = 'URL too long by ' + (size - limit) + ' bytes. Split the diagram or shorten labels.';
    return;
  }
  if (!source.value.trim()) {
    error.textContent = 'Add a node to start, for example api[Orders].';
    return;
  }
  const { signal } = pending = new AbortController();
  timer = setTimeout(async () => {
    try {
      const response = await fetch(link, { signal });
      if (!response.ok) throw Error(await response.text());
      const svg = await response.blob();
      if (signal.aborted) return;
      blob = URL.createObjectURL(svg);
      image.src = blob;
      image.hidden = false;
      get('copy').disabled = false;
      get('open').href = link;
    } catch (e) {
      if (!signal.aborted) error.textContent = e.message;
    }
  }, 160);
}

for (const name of Object.keys(examples)) example.add(new Option(name));
example.add(new Option('Custom', '', false, false));
example.lastElementChild.disabled = true;
example.onchange = () => {
  source.value = examples[example.value];
  refresh();
};
source.oninput = () => {
  example.value = '';
  refresh();
};
for (const button of [get('light'), dark]) {
  button.onclick = () => {
    dark.ariaPressed = String(button === dark);
    get('light').ariaPressed = String(button !== dark);
    refresh();
  };
}
async function copy(value, label) {
  try {
    await navigator.clipboard.writeText(value);
    get('status').textContent = label + ' copied';
  } catch {
    get('status').textContent = 'Clipboard unavailable';
  }
}
get('copy').onclick = () => copy(url.value, 'URL');
fetch('/llms.txt').then(async response => {
  if (response.ok) {
    const instructions = await response.text();
    get('instructions').onclick = () => copy(instructions, 'Guide');
    get('instructions').disabled = false;
  }
}).catch(() => {});
url.onclick = () => url.select();
example.onchange();
