import assert from 'node:assert/strict'
import test from 'node:test'
import { insertPreviews, updatePost } from './pr-previews.mjs'

const repo = 'example/project'
const block = '```braki\n[Inbox] > [Review]\n```'
const event = { pull_request: { number: 12 } }
const comment = { issue: { pull_request: {} }, comment: { id: 501 } }

test('keep the original source through edits, repeat deliveries and removal', () => {
  const source = 'Before\n\n' + block + '\n\n~~~braki\n[Inbox] > [Review]\n~~~\nAfter'
  for (const body of [source, source.replaceAll('\n', '\r\n')]) {
    const { updated, images } = insertPreviews(body, repo)
    assert.equal(images.size, 1)
    assert.match([...images.values()][0], /<svg .*?>[\s\S]*Inbox/)
    assert.equal(updated.match(/!\[Braki diagram\]/g).length, 2)
    assert.ok(updated.indexOf('![Braki diagram]') < updated.indexOf('```braki'))
    assert.equal(insertPreviews(updated, repo).updated, updated)
    const edited = updated.replace('Inbox', 'Queue')
    assert.equal(insertPreviews(edited, repo).updated, insertPreviews(body.replace('Inbox', 'Queue'), repo).updated)
    const removed = updated.replace(/```braki[\s\S]*?```/, '')
    assert.equal(insertPreviews(removed, repo).updated, insertPreviews(body.replace(/```braki[\s\S]*?```/, ''), repo).updated)
  }
})

test('leave other fences, examples and prose alone and never import files', () => {
  const body = ['````markdown', block, '````', '<!--', block, '-->', '<!-- braki-preview -->',
    'Keep this', '```braki', '[Draft]'].join('\n')
  assert.equal(insertPreviews(body, repo, () => assert.fail()).updated, body)
  const { updated, images } = insertPreviews('```braki\nuse("./examples/kit.braki")\n```', repo)
  assert.equal(images.size, 0)
  assert.match(updated, /preview unavailable/)
  assert.equal(insertPreviews(updated, repo).updated, updated)
})

test('update the original PR or conversation comment only if it is still current', async () => {
  for (const [trigger, path] of [[event, 'pulls/12'], [comment, 'issues/comments/501']]) {
    let body = block
    let edits = 0
    async function api(method, route, data) {
      if (route === path && method === 'GET') return { body }
      if (route === 'git/ref/heads/codex/braki-previews') throw Object.assign(Error(), { status: 404 })
      if (route === 'git/trees') {
        assert.match(data.tree[0].content, /^<svg /)
        return { sha: 'tree' }
      }
      if (route === 'git/commits') return { sha: 'tip' }
      if (route === 'git/refs') {
        assert.equal(data.ref, 'refs/heads/codex/braki-previews')
        return
      }
      assert.deepEqual([method, route], ['PATCH', path])
      edits++
      body = data.body
    }
    await updatePost(trigger, repo, api)
    assert.ok(body.endsWith(block))
    await updatePost(trigger, repo, api)
    body = block
    await updatePost(trigger, repo, api, () => { body = 'newer text' })
    assert.equal(body, 'newer text')
    assert.equal(edits, 1)
  }
  await updatePost({ issue: {}, comment: { id: 501 } }, repo, () => assert.fail())
})
