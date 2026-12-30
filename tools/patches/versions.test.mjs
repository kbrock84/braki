import { test } from 'node:test'
import assert from 'node:assert/strict'
import { latest, releases, choose } from './versions.mjs'

test('stay on the exact release line and channel, comparing patches numerically', () => {
  const tags = ['v0.1.10-dev', 'v0.1.9-dev', 'v0.1.11', 'v0.1.012-dev',
    'v0.1.13-beta', 'v0.1.14-dev.1', 'v0.2.20-dev', 'v1.1.50-dev', 'v0.1.15-dev+abc']
  assert.equal(latest('v0.1.8-dev', tags), 'v0.1.10-dev')
  assert.equal(latest('v0.1.8', tags), 'v0.1.11')
  assert.equal(latest('v0.1.12-dev', tags), 'v0.1.12-dev')
  assert.equal(latest('v0.0.28', ['v0.0.29-rc','v0.1.0','v0.0.29']), 'v0.0.29')
  assert.throws(() => latest('main', tags))
})

test('pin the commit behind annotated tags and stop on a moved tag', () => {
  const a = 'a'.repeat(40), b = 'b'.repeat(40)
  const tags = releases([a+'\trefs/tags/v0.1.1-dev', a+'\trefs/tags/v0.1.2-dev',
    b+'\trefs/tags/v0.1.2-dev^{}'].join('\n'))
  assert.deepEqual(choose('v0.1.1-dev', a, tags), { tag: 'v0.1.2-dev', commit: b })
  assert.throws(() => choose('v0.1.1-dev', b, tags))
  assert.throws(() => choose('v0.1.0-dev', a, tags))
})

test('include both dependency groups once, even if one group is empty', async () => {
  const { directPackages } = await import('../update-tools.mjs')
  const devDependencies = { vite: '7.3.8' }
  assert.deepEqual(directPackages({ dependencies: {}, devDependencies }), ['vite'])
  assert.deepEqual(directPackages({ dependencies: { react: '19.3.1', ...devDependencies }, devDependencies }), ['react','vite'])
})
