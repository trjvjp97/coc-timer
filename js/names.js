// Bảng ID → tên lấy từ gói npm clash-of-clans-data (MIT) qua jsDelivr, cache trong localStorage,
// và cách đặt tên cho từng mục đang chạy.

const TOWN_HALL = 1000001;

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
