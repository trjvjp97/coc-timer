import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSnapshot } from '../js/parse.js';
import { slotStatus, assignedItem, attention, upcoming, urgency, SOON_MS, NEAR_MS } from '../js/status.js';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/export.json', import.meta.url), 'utf8'));
const snapshot = buildSnapshot(structuredClone(FIXTURE));
const EXPORTED_AT = 1796556491000;

// Rút gọn để so sánh: mục chỉ giữ id.
const brief = ({ item, ...rest }) => (item ? { ...rest, id: item.id } : rest);

describe('slotStatus', () => {
  it('lúc export: mọi chỗ đều bận', () => {
    assert.deepEqual(slotStatus(snapshot, EXPORTED_AT), {
      builders: { total: 5, busy: 5, free: 0 },
      bbBuilders: { total: 2, busy: 2, free: 0 },
      lab: { busy: true },
      pet: { busy: true },
      starLab: { busy: true },
    });
  });

  it('mục đã qua giờ xong thì trả chỗ', () => {
    const slots = slotStatus(snapshot, 1796557677000); // Archer Tower vừa xong
    assert.deepEqual(slots.builders, { total: 5, busy: 4, free: 1 });
  });

  it('chỗ không tồn tại thì là null', () => {
    const bare = buildSnapshot({ tag: '#TEST0002', timestamp: 1 });
    const slots = slotStatus(bare, 0);
    assert.equal(slots.bbBuilders, null);
    assert.equal(slots.pet, null);
    assert.equal(slots.starLab, null);
  });
});

describe('assignedItem', () => {
  const apprentice = snapshot.helpers.find((helper) => helper.id === 93000000);

  it('trả về mục được gán khi mục chưa xong', () => {
    assert.equal(assignedItem(snapshot, apprentice, EXPORTED_AT).id, 1000070);
  });

  it('trả về null khi mục được gán đã xong hoặc không có mục', () => {
    assert.equal(assignedItem(snapshot, apprentice, 1796810582000), null);
    const prospector = snapshot.helpers.find((helper) => helper.id === 93000002);
    assert.equal(assignedItem(snapshot, prospector, EXPORTED_AT), null);
  });
});

describe('attention', () => {
  it('lúc export: không có việc gì', () => {
    assert.deepEqual(attention(snapshot, EXPORTED_AT), []);
  });

  it('Archer Tower xong: báo xong và 1 thợ rảnh', () => {
    assert.deepEqual(attention(snapshot, 1796557677000).map(brief), [
      { kind: 'done', id: 1000009 },
      { kind: 'free', slot: 'builder', count: 1 },
    ]);
  });

  it('tới giờ trợ thủ có lượt mới', () => {
    assert.deepEqual(attention(snapshot, 1796606843000).map(brief), [
      { kind: 'done', id: 1000009 },
      { kind: 'done', id: 73000011 },
      { kind: 'done', id: 28000000 },
      { kind: 'done', id: 4000041 },
      { kind: 'free', slot: 'builder', count: 2 },
      { kind: 'idle', slot: 'pet' },
      { kind: 'idle', slot: 'starLab' },
      { kind: 'helper-turn', helperIds: [93000002, 93000003] },
    ]);
  });

  it('tới giờ Clock Tower sẵn sàng', () => {
    assert.deepEqual(attention(snapshot, 1796627796000).map(brief), [
      { kind: 'done', id: 1000009 },
      { kind: 'done', id: 73000011 },
      { kind: 'done', id: 28000000 },
      { kind: 'done', id: 4000041 },
      { kind: 'done', id: 1000008 },
      { kind: 'done', id: 1000045 },
      { kind: 'free', slot: 'builder', count: 3 },
      { kind: 'free', slot: 'bbBuilder', count: 1 },
      { kind: 'idle', slot: 'pet' },
      { kind: 'idle', slot: 'starLab' },
      { kind: 'helper-turn', helperIds: [93000002, 93000003] },
      { kind: 'clocktower' },
    ]);
  });

  it('Blacksmith xong: cả hai trợ thủ đều hết việc', () => {
    const unassigned = attention(snapshot, 1796810582000).filter((entry) => entry.kind === 'helper-unassigned');
    assert.deepEqual(unassigned, [
      { kind: 'helper-unassigned', helperId: 93000000 },
      { kind: 'helper-unassigned', helperId: 93000001 },
    ]);
  });

  it('Lab Assistant không được gán mục nào thì báo chưa giao việc', () => {
    const value = structuredClone(FIXTURE);
    for (const unit of value.units) delete unit.helper_recurrent;
    const entries = attention(buildSnapshot(value), EXPORTED_AT);
    assert.deepEqual(entries, [{ kind: 'helper-unassigned', helperId: 93000001 }]);
  });
});

describe('upcoming', () => {
  it('lúc export: 12 sự kiện xếp theo thời gian', () => {
    const events = upcoming(snapshot, EXPORTED_AT);
    assert.deepEqual(events.map((event) => (event.kind === 'item' ? event.item.id : event.kind)), [
      1000009, 73000011, 28000000, 4000041, 'helper-turn', 1000008,
      1000045, 'clocktower', 28000004, 4000023, 1000070, 1000034,
    ]);
    const turn = events.find((event) => event.kind === 'helper-turn');
    assert.deepEqual(turn, { at: 1796606843000, kind: 'helper-turn', helperIds: [93000002, 93000003] });
    assert.equal(events.find((event) => event.kind === 'clocktower').at, 1796627796000);
  });

  it('bỏ sự kiện đã qua, kể cả lượt trợ thủ đúng bằng now', () => {
    const events = upcoming(snapshot, 1796606843000);
    assert.equal(events.some((event) => event.kind === 'helper-turn'), false);
    assert.equal(events[0].item.id, 1000008);
  });

  it('trùng mốc thì mục đứng trước lượt trợ thủ rồi tới Clock Tower', () => {
    const tied = buildSnapshot({
      tag: '#TEST0002',
      timestamp: 1,
      buildings: [{ data: 1000009, lvl: 1, timer: 99 }],
      helpers: [{ data: 93000002, lvl: 1, helper_cooldown: 99 }],
      boosts: { clocktower_cooldown: 99 },
    });
    assert.deepEqual(upcoming(tied, 0).map((event) => event.kind), ['item', 'helper-turn', 'clocktower']);
  });
});

describe('urgency', () => {
  it('hai mốc là 2 giờ và 8 giờ', () => {
    assert.equal(SOON_MS, 2 * 3600 * 1000);
    assert.equal(NEAR_MS, 8 * 3600 * 1000);
  });

  it('còn trên 8 giờ thì không tô', () => {
    assert.equal(urgency(NEAR_MS + 1), null);
  });

  it('còn trên 2 giờ tới đúng 8 giờ là near', () => {
    assert.equal(urgency(NEAR_MS), 'near');
    assert.equal(urgency(SOON_MS + 1), 'near');
  });

  it('còn đúng 2 giờ trở xuống là soon, kể cả 0 và số âm', () => {
    assert.equal(urgency(SOON_MS), 'soon');
    assert.equal(urgency(0), 'soon');
    assert.equal(urgency(-1000), 'soon');
  });
});
