// Bảng ID → tên lấy từ gói npm clash-of-clans-data (MIT) qua jsDelivr, cache trong localStorage,
// và cách đặt tên cho từng mục đang chạy.

const TOWN_HALL = 1000001;
const PACKAGE = 'clash-of-clans-data';
const DATA_API = `https://data.jsdelivr.com/v1/packages/npm/${PACKAGE}`;
const CDN = `https://cdn.jsdelivr.net/npm/${PACKAGE}@`;
const CONCURRENCY = 8;
const MAX_FAILURE_RATIO = 0.1;
const CACHE_KEY = 'coc-timer:names';
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const RETRY_EMPTY_MS = 5 * MINUTE_MS;
const RETRY_MS = HOUR_MS;
const REFRESH_AFTER_MS = 24 * HOUR_MS;
const REQUEST_TIMEOUT_MS = 15 * 1000;
const VERSION_PATTERN = /^[0-9A-Za-z.+-]+$/; // số phiên bản npm, không chứa / ? # để không đổi đường dẫn URL

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function addName(names, value) {
  if (isRecord(value) && Number.isInteger(value.dataId) && typeof value.name === 'string') {
    names[value.dataId] = value.name;
  }
}

// Rút gọn các file của bộ dữ liệu thành { names, thWeaponMax } (spec mục 8.3).
export function extractGameData(objects) {
  const names = {};
  const thWeaponMax = {};
  for (const object of objects) {
    if (!isRecord(object)) continue;
    addName(names, object);
    for (const key of ['modules', 'types']) {
      if (Array.isArray(object[key])) object[key].forEach((child) => addName(names, child));
    }
    if (object.dataId === TOWN_HALL && Array.isArray(object.levels)) {
      for (const level of object.levels) {
        if (isRecord(level) && Number.isInteger(level.level) && Array.isArray(level.weapon?.levels)) {
          thWeaponMax[level.level] = level.weapon.levels.length;
        }
      }
    }
  }
  return { names, thWeaponMax };
}

export function nameOf(gameData, id) {
  return gameData?.names?.[id] ?? `#${id}`;
}

// Tên hiển thị của một mục đang chạy (spec mục 8.5).
export function itemTitle(gameData, item) {
  const next = `${item.level}→${item.level + 1}`;
  if (item.parentId !== null) return `${nameOf(gameData, item.parentId)} · ${nameOf(gameData, item.id)} ${next}`;
  if (item.id === TOWN_HALL && item.weapon !== null) {
    const max = gameData?.thWeaponMax?.[item.level];
    if (Number.isInteger(max) && item.weapon >= max) return `Town Hall ${next}`;
    return `Town Hall ${item.level} · nâng TH hoặc vũ khí`;
  }
  return `${nameOf(gameData, item.id)} ${next}`;
}

// File cần tải (đường dẫn trong gói npm): data/home/ và data/builder/, bỏ trang bị anh hùng và league.
export function isDataFile(path) {
  return /^\/data\/(home|builder)\/.+\.json$/.test(path)
    && !path.startsWith('/data/home/hero-equipment/')
    && !path.startsWith('/data/builder/leagues/');
}

const defaultFetch = (url, init) => fetch(url, init);

async function getJson(fetchFn, url, init) {
  // Request quá 15 giây thì huỷ, để một kết nối treo không chặn mọi lần làm mới về sau.
  const response = await fetchFn(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

// Phiên bản mới nhất của gói npm (spec mục 8.2, bước 1).
export async function fetchLatestVersion(fetchFn = defaultFetch) {
  const body = await getJson(fetchFn, `${DATA_API}/resolved?specifier=latest`, { cache: 'no-cache' });
  if (!isRecord(body) || typeof body.version !== 'string' || !VERSION_PATTERN.test(body.version)) {
    throw new Error('Không đọc được phiên bản mới nhất');
  }
  return body.version;
}

// Tải và rút gọn bộ dữ liệu của một phiên bản (spec mục 8.2, bước 2–4).
// complete = false khi có file tải lỗi (nhưng không quá 10%): dữ liệu vẫn dùng được, chỉ thiếu vài tên.
// URL có số phiên bản nên nội dung không đổi, để trình duyệt cache bình thường.
export async function fetchGameData(version, fetchFn = defaultFetch) {
  const listing = await getJson(fetchFn, `${DATA_API}@${version}?structure=flat`);
  const paths = (Array.isArray(listing?.files) ? listing.files : [])
    .map((file) => file?.name)
    .filter((name) => typeof name === 'string' && isDataFile(name));
  if (paths.length === 0) throw new Error('Danh sách file rỗng');

  const objects = new Array(paths.length); // giữ đúng thứ tự file để kết quả ổn định
  let failures = 0;
  let next = 0;
  async function worker() {
    while (next < paths.length) {
      const index = next++;
      try {
        objects[index] = await getJson(fetchFn, `${CDN}${version}${paths[index]}`);
      } catch {
        failures++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, paths.length) }, () => worker()));
  if (failures > paths.length * MAX_FAILURE_RATIO) throw new Error(`${failures}/${paths.length} file tải lỗi`);
  return { ...extractGameData(objects.filter(Boolean)), complete: failures === 0 };
}

export function loadNamesCache() {
  try {
    const cache = JSON.parse(globalThis.localStorage.getItem(CACHE_KEY));
    if (!isRecord(cache) || !isRecord(cache.names) || !isRecord(cache.thWeaponMax)) return null;
    return {
      version: typeof cache.version === 'string' ? cache.version : null,
      fetchedAt: Number.isFinite(cache.fetchedAt) ? cache.fetchedAt : null,
      attemptedAt: Number.isFinite(cache.attemptedAt) ? cache.attemptedAt : null,
      names: cache.names,
      thWeaponMax: cache.thWeaponMax,
    };
  } catch {
    return null;
  }
}

function saveNamesCache(cache) {
  try {
    globalThis.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Storage bị chặn hoặc đầy: bỏ qua, lần sau tải lại.
  }
}

// Có nên kiểm tra lại bảng tên không (spec mục 8.4).
export function shouldRefresh(cache, now, hasUnknownIds) {
  const attemptedAt = cache?.attemptedAt ?? null;
  const waited = (ms) => attemptedAt === null || now - attemptedAt >= ms;
  if (!cache || cache.fetchedAt === null) return waited(RETRY_EMPTY_MS);
  if (now - cache.fetchedAt >= REFRESH_AFTER_MS) return waited(RETRY_MS);
  return hasUnknownIds && waited(RETRY_MS);
}

let inFlight = null;

// Kiểm tra và tải lại bảng tên khi cần. Trả về cache mới khi kiểm tra thành công; null khi không cần
// hoặc bị lỗi. Phiên bản không đổi thì chỉ tốn 1 request. Mỗi lúc chỉ chạy một lần: gọi trong lúc
// đang chạy thì nhận lại đúng promise đang chạy.
export function refreshGameData({ now = Date.now(), hasUnknownIds = false, fetchFn = defaultFetch } = {}) {
  if (inFlight) return inFlight;
  const cache = loadNamesCache();
  if (!shouldRefresh(cache, now, hasUnknownIds)) return Promise.resolve(null);
  const current = cache ?? { version: null, fetchedAt: null, names: {}, thWeaponMax: {} };
  saveNamesCache({ ...current, attemptedAt: now });
  inFlight = (async () => {
    const version = await fetchLatestVersion(fetchFn);
    const data = version === current.version && current.fetchedAt !== null
      ? { names: current.names, thWeaponMax: current.thWeaponMax, complete: true }
      : await fetchGameData(version, fetchFn);
    // Tải thiếu file thì không ghi version, để lần làm mới sau tải lại đủ thay vì dùng mãi bản thiếu.
    const fresh = {
      version: data.complete ? version : null,
      fetchedAt: now,
      attemptedAt: now,
      names: data.names,
      thWeaponMax: data.thWeaponMax,
    };
    saveNamesCache(fresh);
    return fresh;
  })()
    .catch((error) => {
      console.warn('Không tải được bảng tên mục:', error);
      return null;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
