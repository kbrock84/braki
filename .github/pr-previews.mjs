import { readFileSync } from 'node:fs'
import { updatePost } from '../tools/pr-previews.mjs'

const { GITHUB_REPOSITORY: repo, GITHUB_EVENT_PATH, GH_TOKEN } = process.env
const event = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8'))

async function api(method, path, payload) {
  const result = await fetch('https://api.github.com/repos/' + repo + '/' + path, {
    method, redirect: 'error',
    headers: { Authorization: 'Bearer ' + GH_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!result.ok) throw Object.assign(Error(method + ' ' + path + ' failed (' + result.status + ')'), {
    status: result.status,
  })
  return result.json()
}

await updatePost(event, repo, api)
