import test from 'node:test';
import assert from 'node:assert/strict';
import { examples, imageUrl, limit } from './site/format.mjs';

const origin = 'http://127.0.0.1:8789';
const endpoint = origin + '/render.svg?d=';
const render = (source, dark) => fetch(imageUrl(origin, source, dark));

async function svg(response) {
  const data = await response.text();
  assert.equal(response.status, 200, data.slice(0, 200));
  assert.match(response.headers.get('content-type'), /^image\/svg\+xml/);
  assert.match(response.headers.get('content-security-policy'), /sandbox/);
  assert.match(data, /^<svg /);
  return data;
}

test('each example in the agent guide and playground renders', async () => {
  const guide = await (await fetch(origin + '/llms.txt')).text();
  const samples = [...guide.matchAll(/^!\[.+?\]\((.+)\)$/gm)];
  assert.equal(samples.length, 2);
  for (const [, link] of samples) {
    assert.equal(new URL(link).origin, origin);
    await svg(await fetch(link));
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
  const head = await fetch(imageUrl(origin, source), {method:'HEAD'});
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
    assert.equal((await fetch(endpoint + query)).status, 400);
  const full = endpoint + '[' + 'a'.repeat(limit - endpoint.length - 2) + ']';
  assert.equal((await fetch(full)).status, 200);
  assert.equal((await fetch(full + '+')).status, 414);
  assert.equal((await fetch(full, {method:'POST'})).status, 405);
});
