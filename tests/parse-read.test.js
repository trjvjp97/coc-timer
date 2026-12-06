import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isExport, readExport } from '../js/parse.js';

describe('isExport', () => {
  it('nhận object có tag "#..." và timestamp nguyên dương', () => {
    assert.equal(isExport({ tag: '#TEST0001', timestamp: 1796556491 }), true);
  });

  it('từ chối giá trị không phải object', () => {
    assert.equal(isExport(null), false);
    assert.equal(isExport([]), false);
    assert.equal(isExport('abc'), false);
  });

  it('từ chối tag thiếu hoặc sai dạng', () => {
    assert.equal(isExport({ timestamp: 1 }), false);
    assert.equal(isExport({ tag: 'TEST0001', timestamp: 1 }), false);
    assert.equal(isExport({ tag: '#te', timestamp: 1 }), false);
    assert.equal(isExport({ tag: '#TEST-01', timestamp: 1 }), false);
  });

  it('từ chối timestamp không phải số nguyên dương', () => {
    assert.equal(isExport({ tag: '#TEST0001' }), false);
    assert.equal(isExport({ tag: '#TEST0001', timestamp: '1796556491' }), false);
    assert.equal(isExport({ tag: '#TEST0001', timestamp: 0 }), false);
    assert.equal(isExport({ tag: '#TEST0001', timestamp: 1.5 }), false);
  });

  it('từ chối timestamp vượt giới hạn của Date', () => {
    assert.equal(isExport({ tag: '#TEST0001', timestamp: 8.64e12 }), true);
    assert.equal(isExport({ tag: '#TEST0001', timestamp: 8.64e12 + 1 }), false);
    assert.equal(isExport({ tag: '#TEST0001', timestamp: 5.07e39 }), false);
  });
});

describe('readExport', () => {
  it('đọc JSON hợp lệ, bỏ khoảng trắng hai đầu', () => {
    const result = readExport('  {"tag":"#TEST0001","timestamp":1796556491}\n');
    assert.deepEqual(result, { ok: true, value: { tag: '#TEST0001', timestamp: 1796556491 } });
  });

  it('báo lỗi json khi không parse được', () => {
    assert.deepEqual(readExport('xin chào'), { ok: false, error: 'json' });
    assert.deepEqual(readExport(''), { ok: false, error: 'json' });
  });

  it('báo lỗi future khi thời gian export sau giờ máy quá 24 giờ', () => {
    const now = 1796556491000;
    const at = (seconds) => `{"tag":"#TEST0001","timestamp":${seconds}}`;
    assert.equal(readExport(at(1796556491 + 23 * 3600), now).ok, true);
    assert.deepEqual(readExport(at(1796556491 + 25 * 3600), now), { ok: false, error: 'future' });
    assert.deepEqual(readExport(at(1796556491000), now), { ok: false, error: 'future' }); // nhầm ms thành giây
  });

  it('chuỗi quá 256 KB thì báo format, không cần parse', () => {
    const huge = `{"tag":"#TEST0001","timestamp":1,"pad":"${'x'.repeat(256 * 1024)}"}`;
    assert.deepEqual(readExport(huge), { ok: false, error: 'format' });
  });

  it('báo lỗi format khi parse được nhưng không phải bản export', () => {
    assert.deepEqual(readExport('[1, 2]'), { ok: false, error: 'format' });
    assert.deepEqual(readExport('{"tag":"#TEST0001"}'), { ok: false, error: 'format' });
  });
});
