import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { examples, imageUrl, limit } from './site/format.mjs';
import { handle } from './handler.mjs';

const origin = new URL(process.env.BRAKI_PREVIEW_ORIGIN || 'http://127.0.0.1:8789').origin;
// CI exercises the same handler with the real module, without a server or an open port.
const wasm = process.argv.includes('--in-process')
  ? await WebAssembly.compile(await readFile(new URL('../target/preview/braki.wasm', import.meta.url)))
  : null;
const request = wasm ? (url, init) => handle(new Request(url, init), {}, wasm) : fetch;
const endpoint = origin + '/render.svg?d=';
const render = (source, dark) => request(imageUrl(origin, source, dark));

async function svg(response) {
  const data = await response.text();
  assert.equal(response.status, 200, data.slice(0, 200));
  assert.match(response.headers.get('content-type'), /^image\/svg\+xml/);
  assert.match(response.headers.get('content-security-policy'), /sandbox/);
  assert.match(data, /^<svg /);
  return data;
}

test('each example in the agent guide and playground renders', async () => {
  const guide = await (await request(origin + '/llms.txt')).text();
  const samples = [...guide.matchAll(/^!\[.+?\]\((.+)\)$/gm)];
  assert.equal(samples.length, 2);
  for (const [, link] of samples) {
    assert.equal(new URL(link).origin, origin);
    await svg(await request(link));
  }
  for (const sample of Object.values(examples)) await svg(await render(sample));
});

test('URL encoding preserves labels and the image respects dark mode', async () => {
  const source = '[C++ & #1 (100%) Café 東京] > db[Inbox]';
  const light = await svg(await render(source));
  const label = [...light.matchAll(/<text [^>]*>(.*?)<\/text>/g)]
    .map(match => match[1]).join(' ').replaceAll(/&#38;|&amp;/g, '&');
  assert.equal(label, 'C++ & #1 (100%) Café 東京 Inbox');
  assert.notEqual(light, await svg(await render(source, true)));
  const head = await request(imageUrl(origin, source), {method:'HEAD'});
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('renders inert images and returns plain-text diagnostics', async () => {
  const data = await svg(await render('[Shop](https://example.org)>[Order]'));
  assert.doesNotMatch(data, /href=|<script/);
  const response = await render('[Box]\nuse("./other.braki")');
  assert.equal(response.status, 422);
  assert.match(response.headers.get('content-type'), /^text\/plain/);
  assert.match(await response.text(), /not available/);
});

test('rejects ambiguous URLs and enforces the serialized byte budget', async () => {
  for (const query of ['', '%ZZ', '[A]&d=[B]', '[A]&dark=foo', '[A]&other=value'])
    assert.equal((await request(endpoint + query)).status, 400);
  const full = endpoint + '[' + 'a'.repeat(limit - endpoint.length - 2) + ']';
  assert.equal((await request(full)).status, 200);
  assert.equal((await request(full + '+')).status, 414);
  assert.equal((await request(full, {method:'POST'})).status, 405);
});

if (wasm) test('image module has no host imports and caps memory at 64 MiB', () => {
  assert.deepEqual(WebAssembly.Module.imports(wasm), []);
  const { memory } = new WebAssembly.Instance(wasm).exports;
  const remaining = 1024 - memory.buffer.byteLength / 65536;
  assert.ok(remaining >= 0);
  assert.throws(() => memory.grow(remaining + 1), RangeError);
});
