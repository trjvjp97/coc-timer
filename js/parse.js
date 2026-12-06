// Đọc JSON export của Clash of Clans thành snapshot dễ dùng. Không đụng DOM hay storage.

const TAG_PATTERN = /^#[0-9A-Z]{3,}$/;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// Bản export hợp lệ: object có tag dạng "#..." và timestamp là số nguyên dương (giây).
export function isExport(value) {
  return isObject(value)
    && typeof value.tag === 'string' && TAG_PATTERN.test(value.tag)
    && Number.isInteger(value.timestamp) && value.timestamp > 0;
}

// Đọc chuỗi người dùng dán vào. Trả về { ok: true, value } hoặc { ok: false, error: 'json' | 'format' }.
export function readExport(text) {
  let value;
  try {
    value = JSON.parse(String(text).trim());
  } catch {
    return { ok: false, error: 'json' };
  }
  return isExport(value) ? { ok: true, value } : { ok: false, error: 'format' };
}
