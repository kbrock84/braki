import wasm from '../target/preview/wasm32-unknown-unknown/release/braki.wasm';
import { guide } from './guide.mjs';
import { limit } from './site/format.mjs';

const headers = {
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

function render(source, dark) {
  const { reserve, memory, preview_source } = new WebAssembly.Instance(wasm).exports;
  const input = new TextEncoder().encode(source);
  const address = reserve(input.length);
  new Uint8Array(memory.buffer, address, input.length).set(input);
  const count = preview_source(Number(dark));
  const size = Math.abs(count);
  if (size > 512 * 1024) return null;
  const start = reserve(size);
  const text = new TextDecoder().decode(new Uint8Array(memory.buffer, start, size));
  return { ok: count > 0, text };
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (!['/render.svg', '/llms.txt'].includes(url.pathname)) return env.ASSETS.fetch(request);
    const reply = (status, text, type = 'text/plain') =>
      new Response(request.method === 'HEAD' ? null : text, {
        status, headers: { ...headers, 'Content-Type': type + '; charset=utf-8' },
      });
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    }
    if (url.pathname === '/llms.txt') return reply(200, guide(url.origin));
    if (url.href.length > limit) return reply(414, 'URL too long. Split this diagram into smaller images.');
    try {
      decodeURIComponent(url.search);
    } catch {
      return reply(400, 'Use UTF-8 percent encoding. Write a literal % as %25.');
    }
    const params = url.searchParams;
    if (params.getAll('d').length !== 1 || !params.get('d')?.trim())
      return reply(400, 'Include one nonempty diagram in ?d=');
    if ([...params.keys()].some(k => !['d', 'dark'].includes(k)) ||
        params.getAll('dark').length > 1 || !['0', '1'].includes(params.get('dark') ?? '0'))
      return reply(400, 'Use d and optional dark=1. Encode a literal & as %26.');
    try {
      const result = render(params.get('d'), params.get('dark') === '1');
      if (result === null) return reply(413, 'SVG exceeds 512 KiB. Simplify the diagram.');
      if (!result.ok) return reply(422, result.text || 'Cannot render this diagram.');
      return reply(200, result.text, 'image/svg+xml');
    } catch {
      return reply(422, 'Cannot render this diagram within the preview limits.');
    }
  },
};
