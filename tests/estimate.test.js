import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HELPER_CYCLE_SECONDS, HELPER_SESSION_SECONDS, helperFinishSeconds } from '../js/estimate.js';

describe('helperFinishSeconds', () => {
  it('dùng chu kỳ 23 giờ, mỗi lượt 1 giờ', () => {
    assert.equal(HELPER_CYCLE_SECONDS, 82800);
    assert.equal(HELPER_SESSION_SECONDS, 3600);
  });

  it('Blacksmith trong JSON mẫu: 3 lượt, mỗi lượt trừ thêm 2 giờ', () => {
    assert.equal(helperFinishSeconds({ remaining: 275691, workRate: 2, cooldown: 50352 }), 254091);
  });

  it('Baby Dragon (lab) trong JSON mẫu: xong trước lượt thứ hai', () => {
    assert.equal(helperFinishSeconds({ remaining: 125857, workRate: 1, cooldown: 50352 }), 122257);
  });

  it('lượt bắt đầu ngay khi cooldown bằng 0', () => {
    assert.equal(helperFinishSeconds({ remaining: 3600, workRate: 1, cooldown: 0 }), 1800);
  });

  it('cooldown thiếu hoặc không hợp lệ thì coi như bằng 0', () => {
    assert.equal(helperFinishSeconds({ remaining: 3600, workRate: 1, cooldown: undefined }), 1800);
    assert.equal(helperFinishSeconds({ remaining: 3600, workRate: 1, cooldown: Number.NaN }), 1800);
  });

  it('lượt trước còn chạy khi cooldown lớn hơn 22 giờ', () => {
    // Lượt trước bắt đầu 800 giây trước lúc export, còn chạy 2800 giây.
    assert.equal(helperFinishSeconds({ remaining: 10000, workRate: 1, cooldown: 82000 }), 7200);
  });

  it('không có tốc độ thì giữ nguyên thời gian của game', () => {
    assert.equal(helperFinishSeconds({ remaining: 5000, workRate: 0, cooldown: 100 }), 5000);
  });

  it('đã xong thì trả về 0', () => {
    assert.equal(helperFinishSeconds({ remaining: 0, workRate: 2, cooldown: 100 }), 0);
  });
});
