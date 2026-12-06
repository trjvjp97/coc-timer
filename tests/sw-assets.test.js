import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// sw.js chạy trong service worker, không import được trong Node, nên đọc danh sách ASSETS từ mã nguồn.
const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const assets = [...source.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);

describe('ASSETS trong sw.js', () => {
  it('mọi file trong danh sách đều có thật (thiếu một file là cả bước install thất bại)', () => {
    for (const asset of assets) {
      const path = asset === './' ? 'index.html' : asset.replace(/^\.\//, '');
      assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), `ASSETS có file không tồn tại: ${asset}`);
    }
  });

  it('có đủ mọi file JS của app, để chạy được offline', () => {
    const scripts = readdirSync(new URL('../js/', import.meta.url))
      .filter((name) => name.endsWith('.js'))
      .map((name) => `./js/${name}`);
    for (const script of scripts) assert.ok(assets.includes(script), `ASSETS thiếu ${script}`);
  });
});
