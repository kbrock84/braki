// Run the real binary on a matching host, including the Arm targets.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [target, executable] = process.argv.slice(2);
const arch = { x64: 'x86_64', arm64: 'aarch64' }[process.arch];
const os = { win32: 'pc-windows-msvc', darwin: 'apple-darwin', linux: 'unknown-linux-musl' }[process.platform];
assert.equal(target, `${arch}-${os}`);

const file = readFileSync(executable);
const arm = arch === 'aarch64';
if (process.platform === 'win32') {
  assert.equal(file.readUInt16LE(file.readUInt32LE(60) + 4), arm ? 0xaa64 : 0x8664);
} else if (process.platform === 'darwin') {
  assert.equal(file.readUInt32LE(4), arm ? 0x100000c : 0x1000007);
} else {
  assert.equal(file.readUInt16LE(18), arm ? 183 : 62);
  assert.match(execFileSync('file', [executable], { encoding: 'utf8' }), /statically linked|static-pie linked/);
}
const manifest = readFileSync('blood/cli/package.blood', 'utf8');
const version = /^\s*version: "([^"]+)"/m.exec(manifest)[1];
const run = (...args) => execFileSync(resolve(executable), args, {
  encoding: 'utf8', input: '[start] > [done]\n', timeout: 15000,
});
assert.equal(run('--version').trim(), `braki ${version}`);
assert.match(run('-', '--safe', '-o', '-'), /<svg[\s\S]*start[\s\S]*done/);

// Exercise the native process adapter with no provider, network or existing approvals.
const cwd = mkdtempSync(join(tmpdir(), 'braki-smoke-'));
try {
  writeFileSync(join(cwd, 'offline.braki'), 'run("First", "node -p 123") > run("Second", "node -p 456")\n');
  const events = execFileSync(resolve(executable), [
    'run', 'offline.braki', '--yes', '--json', '--allow', 'node -p 123', '--allow', 'node -p 456',
  ], { cwd, encoding: 'utf8', timeout: 30000, env: { ...process.env, BRAKI_HOME: cwd } });
  const results = events.trim().split('\n').map(line => JSON.parse(line)).filter(e => e.event === 'finished');
  assert.deepEqual(results.map(e => [e.code, e.result]), [[0, '123'], [0, '456']]);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
