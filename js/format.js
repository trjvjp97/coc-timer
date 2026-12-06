// Định dạng thời gian để hiển thị. Mọi hàm dùng múi giờ của máy.

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const MINUTE_MS = 60 * 1000;

const pad2 = (n) => String(n).padStart(2, '0');
const shortDate = (date) => `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;

// Thời gian còn lại, hiện 2 đơn vị lớn nhất giống trong game: "1d 9h", "4h 21m", "12m 5s", "45s".
export function formatDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

// "HH:MM" dạng 24 giờ.
export function formatClock(ms) {
  const date = new Date(ms);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

// Khoá theo ngày lịch, dùng để so sánh và chia nhóm: "YYYY-MM-DD".
export function dayKey(ms) {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

// Cùng ngày với now thì "HH:MM", khác ngày thì "HH:MM dd/MM".
export function formatDateTime(ms, now) {
  const clock = formatClock(ms);
  return dayKey(ms) === dayKey(now) ? clock : `${clock} ${shortDate(new Date(ms))}`;
}

// "Hôm nay", "Ngày mai" (ngày lịch kế tiếp, không phải +24 giờ), hoặc "Thứ Ba 08/12".
export function dayLabel(ms, now) {
  const key = dayKey(ms);
  if (key === dayKey(now)) return 'Hôm nay';
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (key === dayKey(tomorrow.getTime())) return 'Ngày mai';
  const date = new Date(ms);
  return `${WEEKDAYS[date.getDay()]} ${shortDate(date)}`;
}

// Tuổi của bản export: "vừa xong", "5 phút trước", "2 giờ trước", "3 ngày trước" (làm tròn xuống).
export function formatAge(ms) {
  const minutes = Math.floor(Math.max(0, ms) / MINUTE_MS);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}
