import assert from 'node:assert/strict';
import test from 'node:test';
import { npmChannel } from './channel.mjs';

test('npm channel follows the first prerelease identifier and ignores build metadata', () => {
  for (const [suffix, channel] of [
    ['', 'latest'], ['-dev', 'dev'], ['-dev.1', 'dev'],
    ['-beta-dev', 'beta-dev'], ['-beta.1', 'beta'],
  ]) {
    assert.equal(npmChannel('1.2.3' + suffix), channel);
    assert.equal(npmChannel('1.2.3' + suffix + '+build-42'), channel);
  }
});
