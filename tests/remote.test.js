import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseRemoteConfig, fetchRemoteAccounts, planSync } from '../js/remote.js';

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

describe('planSync', () => {
  // Acc đang hiện; url bỏ trống là acc nhập tay.
  const account = (tag, timestamp, url) => ({
    tag, name: tag, export: { tag, timestamp, buildings: [] }, ...(url ? { url } : {}),
  });
  const ok = (name, url, tag, timestamp) => ({ name, url, value: { tag, timestamp, buildings: [] } });

  it('máy mới: lưu mọi bản hợp lệ, link lỗi vào failed theo đúng thứ tự', () => {
    const results = [{ name: 'Hỏng', url: BROKEN, error: 'network' }, ok('Main account', MAIN, '#MAIN0001', 100)];
    assert.deepEqual(planSync([], results), {
      remove: [],
      save: [{ value: results[1].value, name: 'Main account', url: MAIN }],
      failed: [{ name: 'Hỏng', error: 'network' }],
    });
  });

  it('bỏ qua bản trùng tag, link và timestamp với acc đang hiện; lưu bản mới hơn', () => {
    const accounts = [account('#MAIN0001', 100, MAIN), account('#SUB00001', 100, SUB)];
    const results = [ok('Main account', MAIN, '#MAIN0001', 100), ok('Sub account', SUB, '#SUB00001', 200)];
    assert.deepEqual(planSync(accounts, results), {
      remove: [],
      save: [{ value: results[1].value, name: 'Sub account', url: SUB }],
      failed: [],
    });
  });

  it('link đổi sang acc khác: xoá acc cũ của link rồi lưu acc mới, acc nhập tay giữ nguyên', () => {
    const accounts = [account('#MAIN0001', 100, MAIN), account('#HAND0001', 100)];
    const results = [ok('Main account', MAIN, '#NEW00001', 200)];
    assert.deepEqual(planSync(accounts, results), {
      remove: [{ tag: '#MAIN0001', url: MAIN }],
      save: [{ value: results[0].value, name: 'Main account', url: MAIN }],
      failed: [],
    });
  });

  it('hai link trả về cùng một acc: không dùng link nào và không xoá acc nào', () => {
    const accounts = [account('#MAIN0001', 100, MAIN), account('#SUB00001', 100, SUB)];
    const results = [ok('Main account', MAIN, '#SUB00001', 200), ok('Sub account', SUB, '#SUB00001', 200)];
    assert.deepEqual(planSync(accounts, results), {
      remove: [],
      save: [],
      failed: [{ name: 'Main account', error: 'duplicate' }, { name: 'Sub account', error: 'duplicate' }],
    });
  });

  it('hai link đổi acc cho nhau: không xoá acc nào, mỗi acc được gắn sang link mới', () => {
    const accounts = [account('#MAIN0001', 100, MAIN), account('#SUB00001', 100, SUB)];
    const results = [ok('Main account', MAIN, '#SUB00001', 100), ok('Sub account', SUB, '#MAIN0001', 100)];
    const plan = planSync(accounts, results);
    assert.deepEqual(plan.remove, []);
    assert.deepEqual(plan.save.map(({ value, url }) => [value.tag, url]), [['#SUB00001', MAIN], ['#MAIN0001', SUB]]);
  });

  it('link lỗi thì giữ acc đang gắn với link đó', () => {
    const accounts = [account('#MAIN0001', 100, MAIN)];
    const results = [{ name: 'Main account', url: MAIN, error: 'format' }];
    assert.deepEqual(planSync(accounts, results), {
      remove: [],
      save: [],
      failed: [{ name: 'Main account', error: 'format' }],
    });
  });

  it('acc nhập tay hoặc acc có link cũ (đã bỏ khỏi accounts.json) trùng tag thì được gắn sang link mới', () => {
    const accounts = [account('#MAIN0001', 100), account('#SUB00001', 100, 'https://j.example.app/old')];
    const results = [ok('Main account', MAIN, '#MAIN0001', 100), ok('Sub account', SUB, '#SUB00001', 100)];
    assert.deepEqual(planSync(accounts, results), {
      remove: [],
      save: [
        { value: results[0].value, name: 'Main account', url: MAIN },
        { value: results[1].value, name: 'Sub account', url: SUB },
      ],
      failed: [],
    });
  });
});
