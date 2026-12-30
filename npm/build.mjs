// Lays out the npm packages in npm/dist: one per platform holding its binary,
// and the `@braki/cli` launcher, which installs the `braki` command.
//
//   node npm/build.mjs             just this machine, from target/blood
//   node npm/build.mjs <folder>    every platform, from <folder>/<target>/
import { appendFileSync, chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { npmChannel } from './channel.mjs';

// Keep in step with .github/workflows/release.yml.
const PLATFORMS = {
  'win32-x64': 'x86_64-pc-windows-msvc',
  'win32-arm64': 'aarch64-pc-windows-msvc',
  'darwin-x64': 'x86_64-apple-darwin',
  'darwin-arm64': 'aarch64-apple-darwin',
  'linux-x64': 'x86_64-unknown-linux-musl',
  'linux-arm64': 'aarch64-unknown-linux-musl',
};

// npm turns away some names that end in a platform, unless they're in a scope.
const SCOPE = '@braki';

const root = join(import.meta.dirname, '..');
const dist = join(import.meta.dirname, 'dist');
const artifacts = process.argv[2];

const manifest = readFileSync(join(root, 'blood/cli/package.blood'), 'utf8');
const common = {
  version: /^\s*version: "([^"]+)"/m.exec(manifest)[1],
  description: 'A small, bracket-driven diagramming language that renders to SVG or HTML.',
  license: 'Apache-2.0',
  repository: { type: 'git', url: 'git+https://github.com/kbrock84/braki.git' },
};
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== `v${common.version}`) {
  throw new Error('Release tag must match blood/cli/package.blood');
}
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `channel=${npmChannel(common.version)}\n`);
}
const license = [join(root, 'LICENSE'), 'LICENSE'];

function writePackage(name, files, details) {
  const folder = join(dist, name);
  mkdirSync(folder, { recursive: true });
  for (const [from, to] of files) copyFileSync(from, join(folder, to));
  writeFileSync(join(folder, 'package.json'), `${JSON.stringify({ name, ...common, ...details }, null, 2)}\n`);
  console.log(`npm/dist/${name}`);
  return folder;
}

rmSync(dist, { recursive: true, force: true });
const here = `${process.platform}-${process.arch}`;
const names = artifacts ? Object.keys(PLATFORMS) : [here];
for (const platform of names) {
  const [os, cpu] = platform.split('-');
  const binary = os === 'win32' ? 'braki.exe' : 'braki';
  const from = artifacts ? join(artifacts, PLATFORMS[platform]) : join(root, 'target', 'blood');
  const folder = writePackage(`${SCOPE}/${platform}`, [[join(from, binary), binary], license], {
    os: [os],
    cpu: [cpu],
    files: [binary, 'THIRD-PARTY.txt'],
  });
  const notices = join(artifacts || join(root, 'target'), 'notices');
  const parts = ['blood.txt'];
  if (os === 'linux') parts.push('musl.txt');
  writeFileSync(join(folder, 'THIRD-PARTY.txt'), parts.map(file => readFileSync(join(notices, file), 'utf8')).join('\n'));
  // Uploading build artifacts loses the executable bit.
  chmodSync(join(folder, binary), 0o755);
}
writePackage(`${SCOPE}/cli`, [
  [join(root, 'npm', 'braki.js'), 'braki.js'],
  [join(root, 'npm', 'README.md'), 'README.md'],
  license,
], {
  description: 'Draw diagrams from text, export SVG or HTML, and run workflows with scripts and AI agents.',
  keywords: [
    'cli', 'diagrams-as-code', 'flowchart', 'sequence-diagram', 'software-architecture',
    'svg', 'workflow', 'automation', 'ai-agents',
  ],
  bin: { braki: 'braki.js' },
  files: ['braki.js'],
  engines: { node: '>=18' },
  optionalDependencies: Object.fromEntries(names.map((platform) => [`${SCOPE}/${platform}`, common.version])),
});
