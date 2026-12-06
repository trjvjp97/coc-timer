// Danh sách acc lưu trong localStorage. Mỗi acc giữ nguyên bản JSON export để tính lại khi cần.
import { isExport } from './parse.js';

// Prefix "coc-timer:" vì các repo dưới cùng <user>.github.io dùng chung localStorage.
const ACCOUNTS_KEY = 'coc-timer:accounts';
const VIEW_KEY = 'coc-timer:view';
const MAX_NAME_LENGTH = 24;
const VIEWS = ['timeline', 'accounts'];

function normalize(entry) {
  if (typeof entry !== 'object' || entry === null || !isExport(entry.export)) return null;
  const { tag } = entry.export;
  const name = typeof entry.name === 'string' && entry.name.trim() !== '' ? entry.name : tag;
  return { tag, name, export: entry.export };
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
// Trả về { status: 'added' | 'updated' | 'older' | 'storage-error', accounts }.
export function importExport(value) {
  const accounts = loadAccounts();
  const index = accounts.findIndex((account) => account.tag === value.tag);
  let next;
  let status;
  if (index === -1) {
    next = [...accounts, { tag: value.tag, name: value.tag, export: value }];
    status = 'added';
  } else if (value.timestamp >= accounts[index].export.timestamp) {
    next = accounts.map((account, i) => (i === index ? { ...account, export: value } : account));
    status = 'updated';
  } else {
    return { status: 'older', accounts };
  }
  return save(next) ? { status, accounts: next } : { status: 'storage-error', accounts };
}

// Đổi tên: trim, tối đa 24 ký tự; tên rỗng thì đặt lại bằng tag. Lỗi ghi storage thì bỏ qua.
export function renameAccount(tag, name) {
  const trimmed = String(name ?? '').trim().slice(0, MAX_NAME_LENGTH).trim();
  const next = loadAccounts().map((account) => (account.tag === tag ? { ...account, name: trimmed || tag } : account));
  save(next);
  return next;
}

export function deleteAccount(tag) {
  const next = loadAccounts().filter((account) => account.tag !== tag);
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
