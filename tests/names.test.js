import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractGameData, nameOf, itemTitle } from '../js/names.js';

// Mô phỏng vài file của bộ dữ liệu clash-of-clans-data.
const TOWN_HALL_FILE = {
  dataId: 1000001,
  name: 'Town Hall',
  levels: [
    { level: 16, weapon: { name: 'Giga Inferno', levels: [{ level: 1 }] } },
    { level: 17, weapon: { name: 'Inferno Artillery', levels: [{ level: 1 }, { level: 2 }, { level: 3 }, { level: 4 }, { level: 5 }] } },
    { level: 18 },
  ],
};
const CRAFTED_FILE = {
  name: 'Hook Tower',
  modules: [{ dataId: 102000033, name: 'Hitpoints' }, { name: 'Không có ID' }],
  types: [{ dataId: 103000011, name: 'Hook Tower' }],
};
const HELPER_FILE = { dataId: 93000000, name: "Builder's Apprentice", levels: [{ level: 1, workRate: 1 }] };

const gameData = extractGameData([TOWN_HALL_FILE, CRAFTED_FILE, HELPER_FILE, null, 'rác', { dataId: '1', name: 'ID không phải số' }]);

const item = (overrides) => ({ id: 1000009, parentId: null, level: 13, weapon: null, ...overrides });

describe('extractGameData', () => {
  it('lấy tên từ object gốc, modules và types', () => {
    assert.deepEqual(gameData.names, {
      1000001: 'Town Hall',
      102000033: 'Hitpoints',
      103000011: 'Hook Tower',
      93000000: "Builder's Apprentice",
    });
  });

  it('lấy số level vũ khí tối đa theo từng level Town Hall', () => {
    assert.deepEqual(gameData.thWeaponMax, { 16: 1, 17: 5 });
  });
});

describe('nameOf', () => {
  it('trả về tên nếu có, ngược lại là #ID', () => {
    assert.equal(nameOf(gameData, 93000000), "Builder's Apprentice");
    assert.equal(nameOf(gameData, 93000003), '#93000003');
  });

  it('chưa có bảng tên thì cũng trả về #ID', () => {
    assert.equal(nameOf(null, 1000009), '#1000009');
  });
});

describe('itemTitle', () => {
  it('mục thường: tên và level hiện tại → level kế tiếp', () => {
    assert.equal(itemTitle({ names: { 1000009: 'Archer Tower' } }, item()), 'Archer Tower 13→14');
    assert.equal(itemTitle(gameData, item()), '#1000009 13→14');
  });

  it('module Crafting Station ghép tên phòng thủ và tên module', () => {
    const module = item({ id: 102000033, parentId: 103000011, level: 2 });
    assert.equal(itemTitle(gameData, module), 'Hook Tower · Hitpoints 2→3');
  });

  it('Town Hall với vũ khí đã max là nâng Town Hall', () => {
    assert.equal(itemTitle(gameData, item({ id: 1000001, level: 16, weapon: 1 })), 'Town Hall 16→17');
    assert.equal(itemTitle(gameData, item({ id: 1000001, level: 17, weapon: 5 })), 'Town Hall 17→18');
  });

  it('Town Hall với vũ khí chưa max, hoặc chưa biết level tối đa, thì không đoán', () => {
    assert.equal(itemTitle(gameData, item({ id: 1000001, level: 17, weapon: 1 })), 'Town Hall 17 · nâng TH hoặc vũ khí');
    assert.equal(itemTitle(null, item({ id: 1000001, level: 17, weapon: 5 })), 'Town Hall 17 · nâng TH hoặc vũ khí');
  });

  it('Town Hall không có vũ khí thì như mục thường', () => {
    assert.equal(itemTitle(gameData, item({ id: 1000001, level: 9, weapon: null })), 'Town Hall 9→10');
  });
});
