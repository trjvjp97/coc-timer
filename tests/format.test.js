import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDuration, formatClock, dayKey, formatDateTime, dayLabel, formatAge,
} from '../js/format.js';

// Cố định múi giờ để kết quả không phụ thuộc máy chạy test.
process.env.TZ = 'Asia/Ho_Chi_Minh';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const EXPORTED_AT = 1796556491000; // 18:28:11 Chủ Nhật 06/12/2026

describe('formatDuration', () => {
  it('hiện giây khi dưới 1 phút, làm tròn lên', () => {
    assert.equal(formatDuration(0), '0s');
    assert.equal(formatDuration(45 * SEC), '45s');
    assert.equal(formatDuration(44 * SEC + 1), '45s');
  });

  it('coi số âm là 0', () => {
    assert.equal(formatDuration(-5 * SEC), '0s');
  });

  it('hiện 2 đơn vị lớn nhất, kể cả khi đơn vị sau bằng 0', () => {
    assert.equal(formatDuration(12 * MIN + 5 * SEC), '12m 5s');
    assert.equal(formatDuration(MIN), '1m 0s');
    assert.equal(formatDuration(4 * HOUR + 21 * MIN), '4h 21m');
    assert.equal(formatDuration(4 * HOUR), '4h 0m');
    assert.equal(formatDuration(DAY + 9 * HOUR + 59 * MIN), '1d 9h');
    assert.equal(formatDuration(DAY), '1d 0h');
  });
});

describe('formatClock và dayKey', () => {
  it('dùng giờ địa phương dạng 24 giờ', () => {
    assert.equal(formatClock(EXPORTED_AT), '18:28');
    assert.equal(formatClock(1796563241000), '20:20');
    assert.equal(formatClock(new Date(2026, 11, 7, 9, 5).getTime()), '09:05');
  });

  it('dayKey là ngày lịch địa phương', () => {
    assert.equal(dayKey(EXPORTED_AT), '2026-12-06');
    assert.equal(dayKey(new Date(2026, 11, 7, 0, 0).getTime()), '2026-12-07');
  });
});

describe('formatDateTime', () => {
  it('cùng ngày thì chỉ có giờ', () => {
    assert.equal(formatDateTime(1796563241000, EXPORTED_AT), '20:20');
  });

  it('khác ngày thì thêm dd/MM', () => {
    assert.equal(formatDateTime(1796613583000, EXPORTED_AT), '10:19 07/12');
  });
});

describe('dayLabel', () => {
  it('hôm nay, ngày mai, rồi tới thứ và ngày', () => {
    assert.equal(dayLabel(1796563241000, EXPORTED_AT), 'Hôm nay');
    assert.equal(dayLabel(1796613583000, EXPORTED_AT), 'Ngày mai');
    assert.equal(dayLabel(1796678748000, EXPORTED_AT), 'Thứ Ba 08/12');
    assert.equal(dayLabel(1796810582000, EXPORTED_AT), 'Thứ Tư 09/12');
  });

  it('"Ngày mai" tính theo ngày lịch, không phải 24 giờ', () => {
    const lateNight = new Date(2026, 11, 6, 23, 59).getTime();
    const afterMidnight = new Date(2026, 11, 7, 0, 1).getTime();
    assert.equal(dayLabel(afterMidnight, lateNight), 'Ngày mai');
  });
});

describe('formatAge', () => {
  it('dưới 1 phút là "vừa xong"', () => {
    assert.equal(formatAge(0), 'vừa xong');
    assert.equal(formatAge(MIN - 1), 'vừa xong');
    assert.equal(formatAge(-5 * SEC), 'vừa xong');
  });

  it('làm tròn xuống theo phút, giờ, ngày', () => {
    assert.equal(formatAge(MIN), '1 phút trước');
    assert.equal(formatAge(59 * MIN), '59 phút trước');
    assert.equal(formatAge(HOUR), '1 giờ trước');
    assert.equal(formatAge(23 * HOUR + 59 * MIN), '23 giờ trước');
    assert.equal(formatAge(DAY), '1 ngày trước');
    assert.equal(formatAge(3 * DAY + 5 * HOUR), '3 ngày trước');
  });
});
