import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadAccounts, importExport, renameAccount, deleteAccount, loadView, saveView,
} from '../js/accounts.js';

const ACCOUNTS_KEY = 'coc-timer:accounts';
const VIEW_KEY = 'coc-timer:view';

// Node không có localStorage: thay bằng bản giả.
function useStorage(storage) {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

const blockedStorage = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('blocked');
  },
};

const exportOf = (tag, timestamp) => ({ tag, timestamp, buildings: [] });

describe('accounts', () => {
  let storage;

  beforeEach(() => {
    storage = memoryStorage();
    useStorage(storage);
  });

  describe('loadAccounts', () => {
    it('chưa có dữ liệu thì trả về mảng rỗng', () => {
      assert.deepEqual(loadAccounts(), []);
    });

    it('JSON hỏng hoặc không phải mảng thì trả về mảng rỗng', () => {
      storage.setItem(ACCOUNTS_KEY, '{hỏng');
      assert.deepEqual(loadAccounts(), []);
      storage.setItem(ACCOUNTS_KEY, '{"a":1}');
      assert.deepEqual(loadAccounts(), []);
    });

    it('storage bị chặn thì trả về mảng rỗng', () => {
      useStorage(blockedStorage);
      assert.deepEqual(loadAccounts(), []);
    });

    it('lọc phần tử hỏng, tên rỗng thì lấy tag', () => {
      storage.setItem(ACCOUNTS_KEY, JSON.stringify([
        { tag: '#AAA111', name: 'Acc chính', export: exportOf('#AAA111', 10) },
        { tag: '#BBB222', name: '  ', export: exportOf('#BBB222', 10) },
        { tag: '#CCC333', name: 'Hỏng', export: { tag: 'CCC333', timestamp: 10 } },
        null,
        'rác',
      ]));
      assert.deepEqual(loadAccounts(), [
        { tag: '#AAA111', name: 'Acc chính', export: exportOf('#AAA111', 10) },
        { tag: '#BBB222', name: '#BBB222', export: exportOf('#BBB222', 10) },
      ]);
    });
  });

  describe('importExport', () => {
    it('tag mới: thêm vào cuối, tên mặc định là tag', () => {
      importExport(exportOf('#AAA111', 10));
      const result = importExport(exportOf('#BBB222', 10));
      assert.equal(result.status, 'added');
      assert.deepEqual(result.accounts.map((account) => [account.tag, account.name]), [['#AAA111', '#AAA111'], ['#BBB222', '#BBB222']]);
      assert.deepEqual(loadAccounts(), result.accounts);
    });

    it('tag đã có và bản mới hơn hoặc bằng: thay export, giữ tên', () => {
      importExport(exportOf('#AAA111', 10));
      renameAccount('#AAA111', 'Acc chính');
      const newer = importExport(exportOf('#AAA111', 20));
      assert.equal(newer.status, 'updated');
      assert.deepEqual(newer.accounts, [{ tag: '#AAA111', name: 'Acc chính', export: exportOf('#AAA111', 20) }]);
      assert.equal(importExport(exportOf('#AAA111', 20)).status, 'updated');
    });

    it('bản cũ hơn bản đang lưu: không đổi gì', () => {
      importExport(exportOf('#AAA111', 20));
      const result = importExport(exportOf('#AAA111', 10));
      assert.equal(result.status, 'older');
      assert.equal(result.accounts[0].export.timestamp, 20);
      assert.equal(loadAccounts()[0].export.timestamp, 20);
    });

    it('ghi storage lỗi: báo storage-error và giữ danh sách cũ', () => {
      importExport(exportOf('#AAA111', 10));
      storage.setItem = () => {
        throw new Error('QuotaExceededError');
      };
      const result = importExport(exportOf('#BBB222', 10));
      assert.equal(result.status, 'storage-error');
      assert.deepEqual(result.accounts.map((account) => account.tag), ['#AAA111']);
    });
  });

  describe('importExport với acc mặc định (accounts.json)', () => {
    const URL_MAIN = 'https://j.example.app/main';

    it('acc mới lấy tên đã làm gọn và lưu link nguồn', () => {
      const result = importExport(exportOf('#AAA111', 10), { name: '  Main account  ', url: URL_MAIN });
      assert.equal(result.status, 'added');
      assert.deepEqual(loadAccounts(), [{ tag: '#AAA111', name: 'Main account', export: exportOf('#AAA111', 10), url: URL_MAIN }]);
    });

    it('acc đã có: thay export, giữ tên người dùng đặt, gắn link nguồn', () => {
      importExport(exportOf('#AAA111', 10));
      renameAccount('#AAA111', 'Acc chính');
      importExport(exportOf('#AAA111', 20), { name: 'Main account', url: URL_MAIN });
      assert.deepEqual(loadAccounts(), [{ tag: '#AAA111', name: 'Acc chính', export: exportOf('#AAA111', 20), url: URL_MAIN }]);
    });

    it('đổi tên vẫn giữ link nguồn', () => {
      importExport(exportOf('#AAA111', 10), { name: 'Main account', url: URL_MAIN });
      assert.equal(renameAccount('#AAA111', 'Acc chính')[0].url, URL_MAIN);
    });
  });

  describe('renameAccount', () => {
    beforeEach(() => {
      importExport(exportOf('#AAA111', 10));
    });

    it('trim và cắt còn tối đa 24 ký tự', () => {
      assert.equal(renameAccount('#AAA111', '  Acc chính  ')[0].name, 'Acc chính');
      assert.equal(renameAccount('#AAA111', 'x'.repeat(30))[0].name, 'x'.repeat(24));
      assert.equal(loadAccounts()[0].name, 'x'.repeat(24));
    });

    it('tên rỗng thì đặt lại bằng tag', () => {
      renameAccount('#AAA111', 'Acc chính');
      assert.equal(renameAccount('#AAA111', '   ')[0].name, '#AAA111');
    });

    it('tag không tồn tại thì danh sách giữ nguyên', () => {
      assert.deepEqual(renameAccount('#ZZZ999', 'Tên'), loadAccounts());
    });
  });

  describe('deleteAccount', () => {
    it('xoá đúng acc', () => {
      importExport(exportOf('#AAA111', 10));
      importExport(exportOf('#BBB222', 10));
      assert.deepEqual(deleteAccount('#AAA111').map((account) => account.tag), ['#BBB222']);
      assert.deepEqual(loadAccounts().map((account) => account.tag), ['#BBB222']);
    });

    it('có url: chỉ xoá khi acc trong storage vẫn gắn đúng link đó', () => {
      const url = 'https://j.example.app/main';
      importExport(exportOf('#AAA111', 10), { url });
      importExport(exportOf('#BBB222', 10));
      // #BBB222 là acc nhập tay (không gắn link nào) nên được giữ.
      assert.deepEqual(deleteAccount('#BBB222', url).map((account) => account.tag), ['#AAA111', '#BBB222']);
      assert.deepEqual(deleteAccount('#AAA111', url).map((account) => account.tag), ['#BBB222']);
      assert.deepEqual(loadAccounts().map((account) => account.tag), ['#BBB222']);
    });
  });

  describe('loadView và saveView', () => {
    it('mặc định là timeline', () => {
      assert.equal(loadView(), 'timeline');
    });

    it('nhớ chế độ đã lưu', () => {
      saveView('accounts');
      assert.equal(storage.getItem(VIEW_KEY), 'accounts');
      assert.equal(loadView(), 'accounts');
    });

    it('giá trị lạ hoặc storage bị chặn thì dùng timeline', () => {
      storage.setItem(VIEW_KEY, 'grid');
      assert.equal(loadView(), 'timeline');
      useStorage(blockedStorage);
      assert.equal(loadView(), 'timeline');
      assert.doesNotThrow(() => saveView('accounts'));
    });
  });
});
