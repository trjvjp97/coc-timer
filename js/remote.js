// Acc mặc định: danh sách link JSON public (ví dụ jstash) ghi trong accounts.json của repo.
// Mỗi lần mở app, tải bản export mới nhất từ các link đó để mọi máy cùng thấy dữ liệu mới.
import { readExport } from './parse.js';

const CONFIG_URL = './accounts.json';
const REQUEST_TIMEOUT_MS = 15 * 1000;

const defaultFetch = (url, init) => fetch(url, init);

function isHttpsUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

// Lọc nội dung accounts.json: giữ phần tử có name là chuỗi khác rỗng và url là link https.
export function parseRemoteConfig(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => typeof entry === 'object' && entry !== null
      && typeof entry.name === 'string' && entry.name.trim() !== '' && isHttpsUrl(entry.url))
    .map(({ name, url }) => ({ name, url }));
}

// Luôn hỏi lại server (cache: 'no-cache'); request quá 15 giây thì huỷ.
async function getText(fetchFn, url) {
  const response = await fetchFn(url, { cache: 'no-cache', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.text();
}

// Tải accounts.json rồi tải từng link. Trả về mảng { name, url, value } (export hợp lệ)
// hoặc { name, url, error } với error là 'network', 'json', 'format' hoặc 'future'.
// Không đọc được accounts.json thì trả về mảng rỗng: app vẫn dùng dữ liệu đã lưu.
export async function fetchRemoteAccounts(fetchFn = defaultFetch) {
  let config;
  try {
    config = parseRemoteConfig(JSON.parse(await getText(fetchFn, CONFIG_URL)));
  } catch {
    return [];
  }
  return Promise.all(config.map(async ({ name, url }) => {
    let text;
    try {
      text = await getText(fetchFn, url);
    } catch {
      return { name, url, error: 'network' };
    }
    const parsed = readExport(text);
    return parsed.ok ? { name, url, value: parsed.value } : { name, url, error: parsed.error };
  }));
}

// So kết quả tải với danh sách acc đang hiện. Mỗi link gắn với tối đa một acc:
// - Nhiều link trả về cùng một tag: không dùng link nào trong số đó, mỗi link báo lỗi 'duplicate'.
// - remove: acc đang gắn với một link hợp lệ mà không link hợp lệ nào còn trả về tag của nó (link đã
//   đổi sang acc khác), để sửa nội dung link nhiều lần không cộng dồn acc. Acc nhập tay và acc của
//   link lỗi được giữ.
// - save: bản hợp lệ, trừ bản trùng tag, link và timestamp với acc đang hiện.
// Trả về { remove: [{ tag, url }], save: [{ value, name, url }], failed: [{ name, error }] }.
export function planSync(accounts, results) {
  const tagCount = new Map();
  for (const { value } of results) {
    if (value) tagCount.set(value.tag, (tagCount.get(value.tag) ?? 0) + 1);
  }
  const accepted = results.filter(({ value }) => value && tagCount.get(value.tag) === 1);
  const failed = results
    .filter(({ value }) => !value || tagCount.get(value.tag) > 1)
    .map(({ name, value, error }) => ({ name, error: value ? 'duplicate' : error }));
  const acceptedTags = new Set(accepted.map(({ value }) => value.tag));
  const acceptedUrls = new Set(accepted.map(({ url }) => url));
  const remove = accounts
    .filter((account) => acceptedUrls.has(account.url) && !acceptedTags.has(account.tag))
    .map(({ tag, url }) => ({ tag, url }));
  const save = accepted
    .filter(({ url, value }) => !accounts.some((account) => account.tag === value.tag
      && account.url === url && account.export.timestamp === value.timestamp))
    .map(({ name, url, value }) => ({ value, name, url }));
  return { remove, save, failed };
}
