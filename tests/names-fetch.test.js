import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  isDataFile, fetchLatestVersion, fetchGameData, loadNamesCache, shouldRefresh, refreshGameData,
} from '../js/names.js';

const DATA_API = 'https://data.jsdelivr.com/v1/packages/npm/clash-of-clans-data';
const CDN = 'https://cdn.jsdelivr.net/npm/clash-of-clans-data@';
const RESOLVE_URL = `${DATA_API}/resolved?specifier=latest`;
const CACHE_KEY = 'coc-timer:names';
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

// Node không có localStorage: thay bằng bản giả.
function useStorage(storage) {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

const response = (body, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body });

// fetch giả: trả lời theo bảng URL → body; URL không có trong bảng thì trả lỗi 500.
function fakeFetch(routes) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    return url in routes ? response(routes[url]) : response(null, false);
  };
  return { fetchFn, calls };
}

const FILES = {
  '/data/home/heroes/barbarian-king.json': { dataId: 28000000, name: 'Barbarian King' },
  '/data/home/town-hall/town-hall.json': { dataId: 1000001, name: 'Town Hall', levels: [{ level: 17, weapon: { levels: [{}, {}, {}, {}, {}] } }] },
  '/data/builder/defenses/multi-mortar.json': { dataId: 1000045, name: 'Multi Mortar' },
};

const TEN_FILES = Object.fromEntries(
  Array.from({ length: 10 }, (_, i) => [`/data/home/troops/t${i}.json`, { dataId: 4000000 + i, name: `T${i}` }]),
);

// Các route của jsDelivr cho một phiên bản: resolve, danh sách file, nội dung file.
function packageRoutes(version, files = FILES, extraFiles = []) {
  return {
    [RESOLVE_URL]: { type: 'npm', name: 'clash-of-clans-data', version },
    [`${DATA_API}@${version}?structure=flat`]: {
      files: [
        { name: '/README.md' },
        ...Object.keys(files).map((name) => ({ name })),
        ...extraFiles.map((name) => ({ name })),
        { name: '/data/home/hero-equipment/giant-gauntlet.json' },
        { name: '/data/builder/leagues/leagues.json' },
        { name: '/data/clan-capital/troops/raid-cart.json' },
      ],
    },
    ...Object.fromEntries(Object.entries(files).map(([name, body]) => [`${CDN}${version}${name}`, body])),
  };
}

describe('isDataFile', () => {
  it('chỉ lấy file JSON trong data/home/ và data/builder/', () => {
    assert.equal(isDataFile('/data/home/heroes/barbarian-king.json'), true);
    assert.equal(isDataFile('/data/builder/troops/raged-barbarian.json'), true);
    assert.equal(isDataFile('/data/clan-capital/troops/raid-cart.json'), false);
    assert.equal(isDataFile('/data/home/heroes/readme.md'), false);
    assert.equal(isDataFile('/images/home/heroes/barbarian-king.json'), false);
  });

  it('bỏ trang bị anh hùng và league', () => {
    assert.equal(isDataFile('/data/home/hero-equipment/giant-gauntlet.json'), false);
    assert.equal(isDataFile('/data/builder/leagues/leagues.json'), false);
  });
});

describe('fetchLatestVersion', () => {
  it('đọc phiên bản mới nhất, hỏi lại server mỗi lần', async () => {
    const { fetchFn, calls } = fakeFetch({ [RESOLVE_URL]: { version: '0.19.1' } });
    assert.equal(await fetchLatestVersion(fetchFn), '0.19.1');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, RESOLVE_URL);
    assert.equal(calls[0].init.cache, 'no-cache');
    assert.ok(calls[0].init.signal instanceof AbortSignal);
  });

  it('thất bại khi lỗi mạng hoặc thiếu version', async () => {
    await assert.rejects(fetchLatestVersion(fakeFetch({}).fetchFn));
    await assert.rejects(fetchLatestVersion(fakeFetch({ [RESOLVE_URL]: { version: '' } }).fetchFn), /phiên bản/);
  });

  it('từ chối version có ký tự làm đổi đường dẫn URL', async () => {
    const { fetchFn } = fakeFetch({ [RESOLVE_URL]: { version: '1.0.0/../x' } });
    await assert.rejects(fetchLatestVersion(fetchFn), /phiên bản/);
  });
});

describe('fetchGameData', () => {
  it('tải đúng các file cần của phiên bản đó', async () => {
    const { fetchFn, calls } = fakeFetch(packageRoutes('0.19.1'));
    const data = await fetchGameData('0.19.1', fetchFn);
    assert.deepEqual(data, {
      names: { 28000000: 'Barbarian King', 1000001: 'Town Hall', 1000045: 'Multi Mortar' },
      thWeaponMax: { 17: 5 },
      complete: true,
    });
    const fileUrls = calls.map((call) => call.url).filter((url) => url.startsWith(CDN));
    assert.deepEqual(fileUrls.sort(), Object.keys(FILES).map((name) => `${CDN}0.19.1${name}`).sort());
    // Mọi request đều có signal để tự huỷ khi quá lâu.
    assert.ok(calls.every((call) => call.init?.signal instanceof AbortSignal));
  });

  it('thất bại khi không tải được danh sách file', async () => {
    await assert.rejects(fetchGameData('0.19.1', fakeFetch({}).fetchFn));
  });

  it('thất bại khi danh sách file rỗng', async () => {
    await assert.rejects(fetchGameData('0.19.1', fakeFetch(packageRoutes('0.19.1', {})).fetchFn), /rỗng/);
  });

  it('bỏ qua lỗi lẻ tẻ, nhưng thất bại khi hơn 10% số file lỗi', async () => {
    // 10 file tải được + 1 file lỗi = 1/11 ≤ 10%: vẫn thành công nhưng đánh dấu là thiếu.
    const oneMissing = fakeFetch(packageRoutes('1.0.0', TEN_FILES, ['/data/home/troops/missing-1.json']));
    const data = await fetchGameData('1.0.0', oneMissing.fetchFn);
    assert.equal(Object.keys(data.names).length, 10);
    assert.equal(data.complete, false);
    // 10 file tải được + 2 file lỗi = 2/12 > 10%: thất bại.
    const twoMissing = fakeFetch(packageRoutes('1.0.0', TEN_FILES, ['/data/home/troops/missing-1.json', '/data/home/troops/missing-2.json']));
    await assert.rejects(fetchGameData('1.0.0', twoMissing.fetchFn), /file tải lỗi/);
  });
});

describe('shouldRefresh', () => {
  const NOW = 10 * 24 * HOUR;
  const fresh = { version: '0.19.1', fetchedAt: NOW - HOUR, attemptedAt: NOW - HOUR, names: {}, thWeaponMax: {} };

  it('chưa có dữ liệu: tải ngay, thử lại sau mỗi 5 phút', () => {
    assert.equal(shouldRefresh(null, NOW, false), true);
    const failed = { version: null, fetchedAt: null, attemptedAt: NOW - 4 * MIN, names: {}, thWeaponMax: {} };
    assert.equal(shouldRefresh(failed, NOW, false), false);
    assert.equal(shouldRefresh({ ...failed, attemptedAt: NOW - 5 * MIN }, NOW, false), true);
  });

  it('dữ liệu cũ hơn 24 giờ: kiểm tra lại, nhưng không quá 1 lần mỗi giờ', () => {
    const stale = { ...fresh, fetchedAt: NOW - 24 * HOUR, attemptedAt: NOW - 24 * HOUR };
    assert.equal(shouldRefresh(stale, NOW, false), true);
    assert.equal(shouldRefresh({ ...stale, attemptedAt: NOW - 30 * MIN }, NOW, false), false);
  });

  it('có ID lạ: kiểm tra lại, nhưng không quá 1 lần mỗi giờ', () => {
    assert.equal(shouldRefresh(fresh, NOW, true), true);
    assert.equal(shouldRefresh({ ...fresh, attemptedAt: NOW - 30 * MIN }, NOW, true), false);
  });

  it('dữ liệu còn mới và không có ID lạ: không kiểm tra', () => {
    assert.equal(shouldRefresh(fresh, NOW, false), false);
  });
});

describe('loadNamesCache và refreshGameData', () => {
  let storage;
  const NOW = 1796556491000;

  beforeEach(() => {
    storage = memoryStorage();
    useStorage(storage);
  });

  it('chưa có cache hoặc cache hỏng thì trả về null', () => {
    assert.equal(loadNamesCache(), null);
    storage.setItem(CACHE_KEY, '{hỏng');
    assert.equal(loadNamesCache(), null);
  });

  it('chưa có dữ liệu: tải phiên bản mới nhất và lưu cache', async () => {
    const { fetchFn } = fakeFetch(packageRoutes('0.19.1'));
    const fresh = await refreshGameData({ now: NOW, fetchFn });
    assert.equal(fresh.version, '0.19.1');
    assert.equal(fresh.fetchedAt, NOW);
    assert.equal(fresh.names[28000000], 'Barbarian King');
    assert.deepEqual(loadNamesCache(), fresh);
  });

  it('phiên bản không đổi: chỉ hỏi phiên bản, không tải lại file', async () => {
    const old = { version: '0.19.1', fetchedAt: NOW - 25 * HOUR, attemptedAt: NOW - 25 * HOUR, names: { 1: 'Cũ' }, thWeaponMax: {} };
    storage.setItem(CACHE_KEY, JSON.stringify(old));
    const { fetchFn, calls } = fakeFetch(packageRoutes('0.19.1'));
    const fresh = await refreshGameData({ now: NOW, fetchFn });
    assert.deepEqual(calls.map((call) => call.url), [RESOLVE_URL]);
    assert.deepEqual(fresh, { ...old, fetchedAt: NOW, attemptedAt: NOW });
  });

  it('có phiên bản mới: tải lại toàn bộ', async () => {
    const old = { version: '0.19.0', fetchedAt: NOW - 25 * HOUR, attemptedAt: NOW - 25 * HOUR, names: { 1: 'Cũ' }, thWeaponMax: {} };
    storage.setItem(CACHE_KEY, JSON.stringify(old));
    const { fetchFn } = fakeFetch(packageRoutes('0.19.1'));
    const fresh = await refreshGameData({ now: NOW, fetchFn });
    assert.equal(fresh.version, '0.19.1');
    assert.equal(fresh.names[1], undefined);
    assert.equal(fresh.names[1000045], 'Multi Mortar');
  });

  it('tải thiếu file: vẫn dùng dữ liệu nhưng không ghi version, lần làm mới sau tải lại đủ', async () => {
    const routes = packageRoutes('1.0.0', TEN_FILES, ['/data/home/troops/missing-1.json']);
    const partial = await refreshGameData({ now: NOW, fetchFn: fakeFetch(routes).fetchFn });
    assert.equal(partial.version, null);
    assert.equal(Object.keys(partial.names).length, 10);
    assert.deepEqual(loadNamesCache(), partial);
    // 24 giờ sau phiên bản vẫn là 1.0.0, nhưng cache không có version nên tải lại danh sách file.
    const second = fakeFetch(routes);
    await refreshGameData({ now: NOW + 24 * HOUR, fetchFn: second.fetchFn });
    assert.ok(second.calls.some((call) => call.url === `${DATA_API}@1.0.0?structure=flat`));
  });

  it('không cần kiểm tra thì trả về null và không gọi mạng', async () => {
    storage.setItem(CACHE_KEY, JSON.stringify({ version: '0.19.1', fetchedAt: NOW, attemptedAt: NOW, names: {}, thWeaponMax: {} }));
    const { fetchFn, calls } = fakeFetch(packageRoutes('0.19.1'));
    assert.equal(await refreshGameData({ now: NOW + MIN, fetchFn }), null);
    assert.equal(calls.length, 0);
  });

  it('lỗi: trả về null, giữ dữ liệu cũ và ghi lại lần thử', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const old = { version: '0.19.0', fetchedAt: NOW - 25 * HOUR, attemptedAt: NOW - 25 * HOUR, names: { 1: 'Cũ' }, thWeaponMax: {} };
    storage.setItem(CACHE_KEY, JSON.stringify(old));
    assert.equal(await refreshGameData({ now: NOW, fetchFn: fakeFetch({}).fetchFn }), null);
    assert.deepEqual(loadNamesCache(), { ...old, attemptedAt: NOW });
  });

  it('gọi lại trong lúc đang chạy thì nhận cùng một promise', async () => {
    const { fetchFn, calls } = fakeFetch(packageRoutes('0.19.1'));
    const first = refreshGameData({ now: NOW, fetchFn });
    const second = refreshGameData({ now: NOW, fetchFn });
    assert.equal(first, second);
    await first;
    assert.equal(calls.filter((call) => call.url === RESOLVE_URL).length, 1);
  });
});
