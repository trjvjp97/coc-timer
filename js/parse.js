// Đọc JSON export của Clash of Clans thành snapshot dễ dùng. Không đụng DOM hay storage.
import { helperFinishSeconds } from './estimate.js';

export const BUILDER_APPRENTICE = 93000000;
export const LAB_ASSISTANT = 93000001;

const TAG_PATTERN = /^#[0-9A-Z]{3,}$/;
// Date chỉ biểu diễn tới 8.64e15 ms; timestamp (giây) lớn hơn là dữ liệu hỏng và làm phép tính ms mất chính xác.
const MAX_TIMESTAMP_SECONDS = 8.64e12;
// Export thật chỉ khoảng 10 KB; chuỗi quá lớn là dữ liệu hỏng và làm app chạy rất chậm.
const MAX_EXPORT_LENGTH = 256 * 1024;
// Export có thời gian sau giờ máy quá 24 giờ là dữ liệu hỏng (hoặc giờ máy sai). Nếu lưu, mọi bản thật
// về sau đều bị coi là cũ hơn và acc bị khoá.
const MAX_FUTURE_MS = 24 * 3600 * 1000;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// Bản export hợp lệ: object có tag dạng "#..." và timestamp là số nguyên dương (giây), không vượt giới hạn của Date.
export function isExport(value) {
  return isObject(value)
    && typeof value.tag === 'string' && TAG_PATTERN.test(value.tag)
    && Number.isInteger(value.timestamp) && value.timestamp > 0 && value.timestamp <= MAX_TIMESTAMP_SECONDS;
}

// Đọc chuỗi dán vào hoặc tải về. Trả về { ok: true, value } hoặc
// { ok: false, error: 'json' | 'format' | 'future' }.
export function readExport(text, now = Date.now()) {
  const source = String(text).trim();
  if (source.length > MAX_EXPORT_LENGTH) return { ok: false, error: 'format' };
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    return { ok: false, error: 'json' };
  }
  if (!isExport(value)) return { ok: false, error: 'format' };
  if (value.timestamp * 1000 > now + MAX_FUTURE_MS) return { ok: false, error: 'future' };
  return { ok: true, value };
}

// ID dùng trong logic (spec mục 4).
const ID = {
  townHall: 1000001,
  buildersHut: 1000015,
  bobsHut: 1000064,
  bobControl: 1000065,
  petHouse: 1000068,
  builderHall: 1000034,
  starLab: 1000046,
  ottosOutpost: 1000078,
};

// Nhóm của từng key trong JSON (spec mục 5.2). Key khác là mảng thì thuộc nhóm "other".
const SECTIONS = {
  buildings: { base: 'home', slot: 'builder', helper: BUILDER_APPRENTICE },
  traps: { base: 'home', slot: 'builder', helper: BUILDER_APPRENTICE },
  heroes: { base: 'home', slot: 'builder', helper: BUILDER_APPRENTICE },
  guardians: { base: 'home', slot: 'builder', helper: BUILDER_APPRENTICE },
  units: { base: 'home', slot: 'lab', helper: LAB_ASSISTANT },
  spells: { base: 'home', slot: 'lab', helper: LAB_ASSISTANT },
  siege_machines: { base: 'home', slot: 'lab', helper: LAB_ASSISTANT },
  pets: { base: 'home', slot: 'pet', helper: null },
  buildings2: { base: 'builder', slot: 'bbBuilder', helper: null },
  traps2: { base: 'builder', slot: 'bbBuilder', helper: null },
  heroes2: { base: 'builder', slot: 'bbBuilder', helper: null },
  units2: { base: 'builder', slot: 'starLab', helper: null },
};
const OTHER_SECTION = { base: 'other', slot: null, helper: null };

const isEntry = (value) => isObject(value) && Number.isInteger(value.data);
const isPositive = (value) => Number.isFinite(value) && value > 0;
const MAX_TIMER_SECONDS = 365 * 24 * 3600; // không nâng cấp nào dài tới 1 năm; lớn hơn là dữ liệu hỏng
const isTimer = (value) => isPositive(value) && value <= MAX_TIMER_SECONDS;
const levelOf = (entry) => (Number.isInteger(entry.lvl) && entry.lvl >= 0 ? entry.lvl : 0);
const entriesOf = (value, key) => (Array.isArray(value[key]) ? value[key].filter(isEntry) : []);

function makeItem(entry, { key, section, group, timestamp, parentId }) {
  const rawEndAt = (timestamp + entry.timer) * 1000;
  return {
    key,
    section,
    base: group.base,
    slot: group.slot,
    id: entry.data,
    parentId,
    level: levelOf(entry),
    weapon: Number.isFinite(entry.weapon) ? entry.weapon : null,
    rawEndAt,
    endAt: rawEndAt,
    estimated: false,
    helperId: entry.helper_recurrent === true && group.helper !== null ? group.helper : null,
  };
}

// Mọi phần tử có timer > 0, kể cả module của Crafting Station, theo thứ tự trong JSON.
function collectItems(value, timestamp) {
  const items = [];
  for (const [section, list] of Object.entries(value)) {
    if (section === 'helpers' || !Array.isArray(list)) continue;
    const group = Object.hasOwn(SECTIONS, section) ? SECTIONS[section] : OTHER_SECTION;
    list.forEach((entry, index) => {
      if (!isEntry(entry)) return;
      const key = `${section}:${index}`;
      if (isTimer(entry.timer)) {
        items.push(makeItem(entry, { key, section, group, timestamp, parentId: null }));
      }
      if (!Array.isArray(entry.types)) return;
      entry.types.forEach((type, t) => {
        if (!isEntry(type) || !Array.isArray(type.modules)) return;
        type.modules.forEach((module, m) => {
          if (isEntry(module) && isTimer(module.timer)) {
            items.push(makeItem(module, { key: `${key}:${t}:${m}`, section, group, timestamp, parentId: type.data }));
          }
        });
      });
    });
  }
  return items;
}

function readCapacity(buildings, buildings2, builderHall) {
  const huts = buildings
    .filter((entry) => entry.data === ID.buildersHut)
    .reduce((sum, entry) => sum + (Number.isInteger(entry.cnt) && entry.cnt > 0 ? entry.cnt : 1), 0);
  const hasBob = buildings.some((entry) => entry.data === ID.bobsHut || entry.data === ID.bobControl)
    || buildings2.some((entry) => entry.data === ID.bobControl && levelOf(entry) >= 5);
  let bbBuilders = 0;
  if (builderHall !== null) {
    bbBuilders = buildings2.some((entry) => entry.data === ID.ottosOutpost) || builderHall >= 6 ? 2 : 1;
  }
  return {
    builders: huts + (hasBob ? 1 : 0),
    bbBuilders,
    hasPetHouse: buildings.some((entry) => entry.data === ID.petHouse),
    hasStarLab: buildings2.some((entry) => entry.data === ID.starLab),
  };
}

function readHelpers(value, items, timestamp) {
  return entriesOf(value, 'helpers').map((entry) => ({
    id: entry.data,
    level: levelOf(entry),
    readyAt: isTimer(entry.helper_cooldown) ? (timestamp + entry.helper_cooldown) * 1000 : null,
    assignedKey: items.find((item) => item.helperId === entry.data)?.key ?? null,
  }));
}

// Mục có trợ thủ gán lặp lại: thay endAt bằng giờ ước tính (spec mục 5.6).
function applyEstimates(items, helpers, timestamp) {
  for (const item of items) {
    if (item.helperId === null) continue;
    const helper = helpers.find((h) => h.id === item.helperId);
    // timestamp quá lớn làm phép tính ngược từ ms mất chính xác: chỉ ước tính khi remaining còn trong giới hạn timer.
    const remaining = item.rawEndAt / 1000 - timestamp;
    if (!helper || helper.level <= 0 || !isTimer(remaining)) continue;
    const seconds = helperFinishSeconds({
      remaining,
      workRate: helper.level,
      cooldown: helper.readyAt === null ? 0 : helper.readyAt / 1000 - timestamp,
    });
    item.endAt = (timestamp + seconds) * 1000;
    item.estimated = true;
  }
}

// Snapshot của một bản export đã hợp lệ (spec mục 5.7). Phần tử sai kiểu bên trong bị bỏ qua.
export function buildSnapshot(value) {
  const { timestamp } = value;
  const buildings = entriesOf(value, 'buildings');
  const buildings2 = entriesOf(value, 'buildings2');
  const townHall = buildings.find((entry) => entry.data === ID.townHall);
  const builderHallEntry = buildings2.find((entry) => entry.data === ID.builderHall);
  const builderHall = builderHallEntry ? levelOf(builderHallEntry) : null;
  const items = collectItems(value, timestamp);
  const helpers = readHelpers(value, items, timestamp);
  applyEstimates(items, helpers, timestamp);
  const clockTower = isObject(value.boosts) ? value.boosts.clocktower_cooldown : undefined;
  return {
    tag: value.tag,
    exportedAt: timestamp * 1000,
    townHall: townHall ? levelOf(townHall) : null,
    townHallWeapon: townHall && Number.isFinite(townHall.weapon) ? townHall.weapon : null,
    builderHall,
    items,
    helpers,
    clockTowerReadyAt: Number.isFinite(clockTower) && clockTower >= 0 && clockTower <= MAX_TIMER_SECONDS
      ? (timestamp + clockTower) * 1000
      : null,
    capacity: readCapacity(buildings, buildings2, builderHall),
  };
}
