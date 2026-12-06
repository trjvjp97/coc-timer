// Danh sách acc lưu trong localStorage. Mỗi acc giữ nguyên bản JSON export để tính lại khi cần.
import { isExport } from './parse.js';

// Prefix "coc-timer:" vì các repo dưới cùng <user>.github.io dùng chung localStorage.
const ACCOUNTS_KEY = 'coc-timer:accounts';
const VIEW_KEY = 'coc-timer:view';
const MAX_NAME_LENGTH = 24;
const VIEWS = ['timeline', 'accounts'];

// Tên hiển thị: trim, tối đa 24 ký tự; rỗng thì dùng tag.
function cleanName(name, tag) {
  return String(name ?? '').trim().slice(0, MAX_NAME_LENGTH).trim() || tag;
}

function normalize(entry) {
  if (typeof entry !== 'object' || entry === null || !isExport(entry.export)) return null;
  const { tag } = entry.export;
  const name = typeof entry.name === 'string' && entry.name.trim() !== '' ? entry.name : tag;
  const account = { tag, name, export: entry.export };
  if (typeof entry.url === 'string') account.url = entry.url; // acc mặc định lấy từ link trong accounts.json
  return account;
}

export function loadAccounts() {
  try {
    const list = JSON.parse(globalThis.localStorage.getItem(ACCOUNTS_KEY) ?? '[]');
    return Array.isArray(list) ? list.map(normalize).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function save(accounts) {
  try {
    globalThis.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    return true;
  } catch {
    return false;
  }
}

// Thêm hoặc thay bản export của một acc. value phải đã qua isExport.
// options.name: tên khi thêm acc mới (mặc định là tag). options.url: link nguồn của acc mặc định.
// Trả về { status: 'added' | 'updated' | 'older' | 'storage-error', accounts }.
export function importExport(value, { name, url } = {}) {
  const accounts = loadAccounts();
  const index = accounts.findIndex((account) => account.tag === value.tag);
  let next;
  let status;
  if (index === -1) {
    const account = { tag: value.tag, name: cleanName(name, value.tag), export: value };
    if (url) account.url = url;
    next = [...accounts, account];
    status = 'added';
  } else if (value.timestamp >= accounts[index].export.timestamp) {
    next = accounts.map((account, i) => (i === index ? { ...account, export: value, ...(url ? { url } : {}) } : account));
    status = 'updated';
  } else {
    return { status: 'older', accounts };
  }
  return save(next) ? { status, accounts: next } : { status: 'storage-error', accounts };
}

// Đổi tên: trim, tối đa 24 ký tự; tên rỗng thì đặt lại bằng tag. Lỗi ghi storage thì bỏ qua.
export function renameAccount(tag, name) {
  const next = loadAccounts().map((account) => (account.tag === tag ? { ...account, name: cleanName(name, tag) } : account));
  save(next);
  return next;
}

// Có url (khi đồng bộ acc mặc định) thì chỉ xoá khi acc trong storage vẫn gắn đúng link đó: tab đang mở
// từ trước có thể còn hiện bản cũ, trong khi tab khác vừa nhập tay lại acc cùng tag.
export function deleteAccount(tag, url) {
  const next = loadAccounts().filter((account) => account.tag !== tag || (url !== undefined && account.url !== url));
  save(next);
  return next;
}

// Chế độ xem dùng lần cuối: 'timeline' (mặc định) hoặc 'accounts'.
export function loadView() {
  try {
    const view = globalThis.localStorage.getItem(VIEW_KEY);
    return VIEWS.includes(view) ? view : 'timeline';
  } catch {
    return 'timeline';
  }
}

export function saveView(view) {
  try {
    globalThis.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Bỏ qua: lần sau dùng chế độ mặc định.
  }
}
