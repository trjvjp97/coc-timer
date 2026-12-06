import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseRemoteConfig, fetchRemoteAccounts } from '../js/remote.js';

const MAIN = 'https://j.example.app/main';
const SUB = 'https://j.example.app/sub';
const BROKEN = 'https://j.example.app/broken';

const exportText = (tag, timestamp) => JSON.stringify({ tag, timestamp, buildings: [] });

// fetch giả: trả lời theo bảng URL → nội dung chữ; URL không có trong bảng thì trả lỗi 500.
function fakeFetch(routes) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    const ok = url in routes;
    return { ok, status: ok ? 200 : 500, text: async () => routes[url] };
  };
  return { fetchFn, calls };
}

describe('parseRemoteConfig', () => {
  it('giữ phần tử có name và link https', () => {
    assert.deepEqual(parseRemoteConfig([{ name: 'Main account', url: MAIN, extra: 1 }]), [{ name: 'Main account', url: MAIN }]);
  });

  it('bỏ phần tử thiếu name, name rỗng, link không phải https hoặc không hợp lệ', () => {
    assert.deepEqual(parseRemoteConfig([
      null,
      'rác',
      { url: MAIN },
      { name: '  ', url: MAIN },
      { name: 'Http', url: 'http://j.example.app/x' },
      { name: 'Sai', url: 'không phải link' },
      { name: 'Sub account', url: SUB },
    ]), [{ name: 'Sub account', url: SUB }]);
  });

  it('không phải mảng thì trả về mảng rỗng', () => {
    assert.deepEqual(parseRemoteConfig({ name: 'x', url: MAIN }), []);
    assert.deepEqual(parseRemoteConfig(null), []);
  });
});

describe('fetchRemoteAccounts', () => {
  const config = JSON.stringify([
    { name: 'Main account', url: MAIN },
    { name: 'Sub account', url: SUB },
    { name: 'Hỏng', url: BROKEN },
  ]);

  it('tải accounts.json rồi từng link, trả kết quả theo đúng thứ tự', async () => {
    const { fetchFn, calls } = fakeFetch({
      './accounts.json': config,
      [MAIN]: exportText('#MAIN0001', 100),
      [SUB]: 'không phải JSON',
    });
    const results = await fetchRemoteAccounts(fetchFn);
    assert.deepEqual(results, [
      { name: 'Main account', url: MAIN, value: { tag: '#MAIN0001', timestamp: 100, buildings: [] } },
      { name: 'Sub account', url: SUB, error: 'json' },
      { name: 'Hỏng', url: BROKEN, error: 'network' },
    ]);
    // Mọi request đều hỏi lại server và có signal để tự huỷ khi quá lâu.
    assert.ok(calls.every((call) => call.init.cache === 'no-cache' && call.init.signal instanceof AbortSignal));
  });

  it('JSON đúng cú pháp nhưng không phải bản export thì báo format', async () => {
    const { fetchFn } = fakeFetch({ './accounts.json': JSON.stringify([{ name: 'Main account', url: MAIN }]), [MAIN]: '{"a":1}' });
    assert.deepEqual(await fetchRemoteAccounts(fetchFn), [{ name: 'Main account', url: MAIN, error: 'format' }]);
  });

  it('bản export có thời gian ở tương lai thì báo future', async () => {
    const { fetchFn } = fakeFetch({ './accounts.json': JSON.stringify([{ name: 'Main account', url: MAIN }]), [MAIN]: exportText('#MAIN0001', 4e9) });
    assert.deepEqual(await fetchRemoteAccounts(fetchFn), [{ name: 'Main account', url: MAIN, error: 'future' }]);
  });

  it('không đọc được accounts.json thì trả về mảng rỗng', async () => {
    assert.deepEqual(await fetchRemoteAccounts(fakeFetch({}).fetchFn), []);
    assert.deepEqual(await fetchRemoteAccounts(fakeFetch({ './accounts.json': '{hỏng' }).fetchFn), []);
  });
});
