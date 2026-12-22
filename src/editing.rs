//! Byte offsets for local source-preserving edits. Use the same grammar as the
//! compiler so braces, colors and delimiters inside prompts are never mistaken
//! for structure.
use crate::{
    Source, Span,
    diagnostics::Reporter,
    parse::{NodeExpr, Statement, StatementKind, parse},
};
use std::collections::HashMap;

#[derive(Default)]
pub struct Index {
    pub nodes: HashMap<usize, Literal>,
    pub links: Vec<(String, String, Span)>,
    pub heading: Option<Span>,
    pub direction: Option<Span>,
}
pub struct Literal {
    pub label: Span,
    pub work: Option<Span>,
    pub statement: Span,
    pub standalone: bool,
    pub color: Option<Span>,
    pub end: usize,
    pub has_style: bool,
}

pub fn index(text: &str) -> Index {
    let mut index = Index::default();
    let source = Source { name: String::new(), text: text.to_string() };
    let statements = parse(&source, &mut Reporter::default());
    index.visit(&statements, text);
    index
}
impl Index {
    fn visit(&mut self, statements: &[Statement], text: &str) {
        for s in statements {
            if let StatementKind::Diagram { looks, .. } = &s.kind {
                self.heading = Some(s.span);
                self.direction = looks.iter().find(|w| matches!(w.value.as_str(), "down" | "right")).map(|w| w.span);
            }
            let StatementKind::Chain(chain) = &s.kind else { continue };
            if let [a, b] = chain.stops.as_slice()
                && let ([NodeExpr::Ref(a)], [NodeExpr::Ref(b)]) = (a.as_slice(), b.as_slice())
            {
                self.links.push((a.name.clone(), b.name.clone(), s.span));
            }
            for expr in chain.stops.iter().flatten() {
                let NodeExpr::Literal(lit) = expr else { continue };
                let mut end = lit.span.end;
                if let Some(body) = &lit.body {
                    self.visit(body, text);
                    if let Some(at) = text[lit.label.span.end..end].find('{') {
                        end = lit.label.span.end + at;
                    }
                }
                end = text[..end].trim_end().len();
                let color = lit
                    .looks
                    .iter()
                    .rev()
                    .find(|w| w.value.starts_with('#') || crate::looks::COLORS.iter().any(|(name, _)| *name == w.value))
                    .map(|w| w.span);
                self.nodes.insert(
                    lit.span.start,
                    Literal {
                        label: lit.label.span,
                        work: lit.step.as_ref().and_then(|s| s.0.as_ref()).map(|s| s.span),
                        statement: s.span,
                        standalone: chain.links.is_empty() && chain.stops[0].len() == 1,
                        color,
                        end,
                        has_style: !lit.looks.is_empty() || text[..end].ends_with("()"),
                    },
                );
            }
        }
    }
}
