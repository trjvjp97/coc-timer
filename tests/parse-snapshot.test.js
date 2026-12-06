import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSnapshot, BUILDER_APPRENTICE, LAB_ASSISTANT } from '../js/parse.js';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/export.json', import.meta.url), 'utf8'));
const fixture = () => structuredClone(FIXTURE);

describe('buildSnapshot với JSON mẫu', () => {
  const snapshot = buildSnapshot(fixture());

  it('đọc thông tin acc', () => {
    assert.equal(snapshot.tag, '#TEST0001');
    assert.equal(snapshot.exportedAt, 1796556491000);
    assert.equal(snapshot.townHall, 17);
    assert.equal(snapshot.townHallWeapon, 1);
    assert.equal(snapshot.builderHall, 8);
  });

  it('ra đúng 10 mục đang chạy, theo thứ tự trong JSON', () => {
    const summary = snapshot.items.map(({ section, id, level, endAt, estimated }) => [section, id, level, endAt, estimated]);
    assert.deepEqual(summary, [
      ['buildings', 1000009, 13, 1796557676000, false],
      ['buildings', 1000008, 19, 1796613583000, false],
      ['buildings', 1000070, 9, 1796810582000, true],
      ['units', 4000023, 7, 1796678748000, true],
      ['heroes', 28000000, 42, 1796570993000, false],
      ['heroes', 28000004, 34, 1796642991000, false],
      ['pets', 73000011, 4, 1796563241000, false],
      ['buildings2', 1000034, 8, 1796944795000, false],
      ['buildings2', 1000045, 5, 1796620613000, false],
      ['units2', 4000041, 13, 1796573487000, false],
    ]);
  });

  it('giữ giờ xong theo game ở rawEndAt', () => {
    const blacksmith = snapshot.items.find((item) => item.id === 1000070);
    const babyDragon = snapshot.items.find((item) => item.id === 4000023);
    assert.equal(blacksmith.rawEndAt, 1796832182000);
    assert.equal(babyDragon.rawEndAt, 1796682348000);
  });

  it('gắn nhóm, chỗ chiếm và trợ thủ cho từng mục', () => {
    const [archerTower] = snapshot.items;
    assert.deepEqual(
      { key: archerTower.key, base: archerTower.base, slot: archerTower.slot, parentId: archerTower.parentId, weapon: archerTower.weapon, helperId: archerTower.helperId },
      { key: 'buildings:1', base: 'home', slot: 'builder', parentId: null, weapon: null, helperId: null },
    );
    assert.equal(snapshot.items.find((item) => item.id === 1000070).helperId, BUILDER_APPRENTICE);
    assert.equal(snapshot.items.find((item) => item.id === 4000023).helperId, LAB_ASSISTANT);
    const slots = Object.fromEntries(snapshot.items.map((item) => [item.id, `${item.base}/${item.slot}`]));
    assert.equal(slots[73000011], 'home/pet');
    assert.equal(slots[1000045], 'builder/bbBuilder');
    assert.equal(slots[4000041], 'builder/starLab');
  });

  it('đếm sức chứa', () => {
    assert.deepEqual(snapshot.capacity, { builders: 5, bbBuilders: 2, hasPetHouse: true, hasStarLab: true });
  });

  it('đọc trợ thủ và mục được gán', () => {
    const blacksmithKey = snapshot.items.find((item) => item.id === 1000070).key;
    const babyDragonKey = snapshot.items.find((item) => item.id === 4000023).key;
    assert.deepEqual(snapshot.helpers, [
      { id: 93000000, level: 2, readyAt: 1796606843000, assignedKey: blacksmithKey },
      { id: 93000001, level: 1, readyAt: 1796606843000, assignedKey: babyDragonKey },
      { id: 93000002, level: 1, readyAt: 1796606843000, assignedKey: null },
      { id: 93000003, level: 1, readyAt: 1796606843000, assignedKey: null },
    ]);
  });

  it('đọc giờ Clock Tower', () => {
    assert.equal(snapshot.clockTowerReadyAt, 1796627796000);
  });
});

describe('buildSnapshot với dữ liệu tự tạo', () => {
  const base = { tag: '#TEST0002', timestamp: 1000 };

  it('module Crafting Station có timer thành một mục riêng', () => {
    const snapshot = buildSnapshot({
      ...base,
      buildings: [{ data: 1000097, types: [{ data: 103000011, modules: [{ data: 102000033, lvl: 1 }, { data: 102000034, lvl: 2, timer: 60 }] }] }],
    });
    assert.equal(snapshot.items.length, 1);
    const [module] = snapshot.items;
    assert.deepEqual(
      [module.key, module.id, module.parentId, module.level, module.slot, module.endAt],
      ['buildings:0:0:1', 102000034, 103000011, 2, 'builder', 1060000],
    );
  });

  it('key lạ có phần tử mang timer thì vào nhóm other', () => {
    const snapshot = buildSnapshot({ ...base, equipment: [{ data: 90000000, lvl: 3, timer: 10 }], house_parts: [82000000] });
    assert.deepEqual(snapshot.items.map((item) => [item.section, item.base, item.slot]), [['equipment', 'other', null]]);
  });

  it('Town Hall đang chạy giữ level vũ khí', () => {
    const snapshot = buildSnapshot({ ...base, buildings: [{ data: 1000001, lvl: 17, weapon: 2, timer: 100 }] });
    assert.equal(snapshot.items[0].weapon, 2);
    assert.equal(snapshot.townHallWeapon, 2);
  });

  it('thợ B.O.B: có B.O.B\'s Hut, hoặc B.O.B Control ở Builder Base từ level 5', () => {
    const huts = [{ data: 1000015, lvl: 2, cnt: 4 }, { data: 1000015, lvl: 3 }];
    assert.equal(buildSnapshot({ ...base, buildings: [...huts, { data: 1000064, lvl: 1, cnt: 1 }] }).capacity.builders, 6);
    assert.equal(buildSnapshot({ ...base, buildings: huts, buildings2: [{ data: 1000065, lvl: 5 }] }).capacity.builders, 6);
    assert.equal(buildSnapshot({ ...base, buildings: huts, buildings2: [{ data: 1000065, lvl: 4 }] }).capacity.builders, 5);
  });

  it('thợ Builder Base: 0 khi chưa có Builder Hall, 2 khi có O.T.T.O hoặc Builder Hall từ 6', () => {
    assert.equal(buildSnapshot(base).capacity.bbBuilders, 0);
    assert.equal(buildSnapshot({ ...base, buildings2: [{ data: 1000034, lvl: 5 }] }).capacity.bbBuilders, 1);
    assert.equal(buildSnapshot({ ...base, buildings2: [{ data: 1000034, lvl: 6 }] }).capacity.bbBuilders, 2);
    assert.equal(buildSnapshot({ ...base, buildings2: [{ data: 1000034, lvl: 4 }, { data: 1000078, lvl: 1 }] }).capacity.bbBuilders, 2);
  });

  it('helper_recurrent nhưng thiếu trợ thủ tương ứng thì không ước tính', () => {
    const snapshot = buildSnapshot({ ...base, buildings: [{ data: 1000070, lvl: 9, timer: 5000, helper_recurrent: true }] });
    const [item] = snapshot.items;
    assert.equal(item.helperId, BUILDER_APPRENTICE);
    assert.equal(item.estimated, false);
    assert.equal(item.endAt, item.rawEndAt);
  });

  it('trợ thủ không có helper_cooldown thì readyAt là null', () => {
    const snapshot = buildSnapshot({ ...base, helpers: [{ data: 93000002, lvl: 1 }] });
    assert.deepEqual(snapshot.helpers, [{ id: 93000002, level: 1, readyAt: null, assignedKey: null }]);
  });

  it('bỏ qua phần tử sai kiểu, không lỗi khi thiếu các mảng', () => {
    const snapshot = buildSnapshot({
      ...base,
      buildings: [null, 'x', { lvl: 3, timer: 10 }, { data: 1000009, lvl: 3, timer: 'abc' }, { data: 1000009, lvl: 3, timer: -5 }],
      boosts: 'không phải object',
    });
    assert.deepEqual(snapshot.items, []);
    assert.equal(snapshot.townHall, null);
    assert.equal(snapshot.builderHall, null);
    assert.equal(snapshot.clockTowerReadyAt, null);
    assert.deepEqual(snapshot.helpers, []);
    assert.deepEqual(snapshot.capacity, { builders: 0, bbBuilders: 0, hasPetHouse: false, hasStarLab: false });
  });
});

describe('dữ liệu cố tình phá', () => {
  const base = { tag: '#TEST0002', timestamp: 1000 };
  it('cooldown quá 1 năm bị bỏ qua, Clock Tower bằng 0 vẫn hợp lệ', () => {
    const snapshot = buildSnapshot({
      ...base,
      helpers: [{ data: 93000002, lvl: 1, helper_cooldown: 1e300 }],
      boosts: { clocktower_cooldown: 1e300 },
    });
    assert.equal(snapshot.helpers[0].readyAt, null);
    assert.equal(snapshot.clockTowerReadyAt, null);
    assert.equal(buildSnapshot({ ...base, boosts: { clocktower_cooldown: 0 } }).clockTowerReadyAt, 1000000);
  });
  it('key trùng tên thuộc tính của Object.prototype vẫn vào nhóm other', () => {
    for (const key of ['constructor', 'toString', '__proto__']) {
      const value = JSON.parse(`{"tag":"#TEST0002","timestamp":1000,"${key}":[{"data":1,"timer":10,"helper_recurrent":true}]}`);
      const [item] = buildSnapshot(value).items;
      assert.deepEqual([item.base, item.slot, item.helperId], ['other', null, null]);
    }
  });
  it('timer quá lớn bị bỏ qua, không treo khi có trợ thủ', () => {
    const snapshot = buildSnapshot({ ...base, buildings: [{ data: 1000070, timer: 1e22, helper_recurrent: true }], helpers: [{ data: 93000000, lvl: 1 }] });
    assert.deepEqual(snapshot.items, []);
  });
});

describe('timestamp khổng lồ', () => {
  it('không làm treo ước tính', () => {
    const value = JSON.parse('{"tag":"#TEST0002","timestamp":5.07e+39,"buildings":[{"data":1000070,"lvl":9,"timer":60,"helper_recurrent":true}],"helpers":[{"data":93000000,"lvl":1}]}');
    assert.equal(buildSnapshot(value).items[0].estimated, false);
  });
});
