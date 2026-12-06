// Tình trạng của một snapshot tại thời điểm now (ms): chỗ trống, việc cần làm, sự kiện sắp tới; và mức gần của một mốc.
import { BUILDER_APPRENTICE, LAB_ASSISTANT } from './parse.js';

// Hai trợ thủ được gán vào một mục nâng cấp; các trợ thủ khác (Alchemist, Prospector…) dùng theo lượt.
const ASSIGNABLE = new Set([BUILDER_APPRENTICE, LAB_ASSISTANT]);

const isPending = (item, now) => item.endAt > now;

function countBusy(snapshot, slot, now) {
  return snapshot.items.filter((item) => item.slot === slot && isPending(item, now)).length;
}

function builderSlot(total, busy) {
  return { total, busy, free: Math.max(0, total - busy) };
}

export function slotStatus(snapshot, now) {
  const { capacity } = snapshot;
  return {
    builders: builderSlot(capacity.builders, countBusy(snapshot, 'builder', now)),
    bbBuilders: capacity.bbBuilders > 0 ? builderSlot(capacity.bbBuilders, countBusy(snapshot, 'bbBuilder', now)) : null,
    lab: { busy: countBusy(snapshot, 'lab', now) > 0 },
    pet: capacity.hasPetHouse ? { busy: countBusy(snapshot, 'pet', now) > 0 } : null,
    starLab: capacity.hasStarLab ? { busy: countBusy(snapshot, 'starLab', now) > 0 } : null,
  };
}

// Mục mà trợ thủ đang được gán, nếu mục đó chưa xong. Không có thì trả về null.
export function assignedItem(snapshot, helper, now) {
  const item = snapshot.items.find((candidate) => candidate.key === helper.assignedKey);
  return item && isPending(item, now) ? item : null;
}

// Danh sách việc cần vào game xử lý, theo thứ tự ở spec mục 7.
export function attention(snapshot, now) {
  const result = snapshot.items
    .filter((item) => !isPending(item, now))
    .sort((a, b) => a.endAt - b.endAt)
    .map((item) => ({ kind: 'done', item }));
  const slots = slotStatus(snapshot, now);
  if (slots.builders.free > 0) result.push({ kind: 'free', slot: 'builder', count: slots.builders.free });
  if (slots.bbBuilders && slots.bbBuilders.free > 0) {
    result.push({ kind: 'free', slot: 'bbBuilder', count: slots.bbBuilders.free });
  }
  for (const slot of ['lab', 'pet', 'starLab']) {
    if (slots[slot] && !slots[slot].busy) result.push({ kind: 'idle', slot });
  }
  for (const helper of snapshot.helpers) {
    if (ASSIGNABLE.has(helper.id) && !assignedItem(snapshot, helper, now)) {
      result.push({ kind: 'helper-unassigned', helperId: helper.id });
    }
  }
  const ready = snapshot.helpers
    .filter((helper) => !ASSIGNABLE.has(helper.id) && (helper.readyAt === null || helper.readyAt <= now))
    .map((helper) => helper.id);
  if (ready.length > 0) result.push({ kind: 'helper-turn', helperIds: ready });
  if (snapshot.clockTowerReadyAt !== null && snapshot.clockTowerReadyAt <= now) result.push({ kind: 'clocktower' });
  return result;
}

// Các sự kiện có mốc sau now, xếp theo thời gian. Trùng mốc thì giữ thứ tự: mục, trợ thủ, Clock Tower.
export function upcoming(snapshot, now) {
  const events = snapshot.items
    .filter((item) => isPending(item, now))
    .map((item) => ({ at: item.endAt, kind: 'item', item }));
  const turns = new Map(); // readyAt → danh sách ID trợ thủ
  for (const helper of snapshot.helpers) {
    if (ASSIGNABLE.has(helper.id) || helper.readyAt === null || helper.readyAt <= now) continue;
    if (!turns.has(helper.readyAt)) turns.set(helper.readyAt, []);
    turns.get(helper.readyAt).push(helper.id);
  }
  for (const [at, helperIds] of turns) events.push({ at, kind: 'helper-turn', helperIds });
  if (snapshot.clockTowerReadyAt !== null && snapshot.clockTowerReadyAt > now) {
    events.push({ at: snapshot.clockTowerReadyAt, kind: 'clocktower' });
  }
  return events.sort((a, b) => a.at - b.at);
}

export const SOON_MS = 2 * 3600 * 1000; // còn ≤ 2 giờ: mức "sắp xong"
export const NEAR_MS = 8 * 3600 * 1000; // còn ≤ 8 giờ: mức "chuẩn bị"

// Mức gần của một mốc sắp tới, với msLeft = at − now (spec mục 7): 'soon', 'near' hoặc null.
export function urgency(msLeft) {
  if (msLeft <= SOON_MS) return 'soon';
  if (msLeft <= NEAR_MS) return 'near';
  return null;
}
