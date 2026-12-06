// Ước tính giờ xong khi nâng cấp được gán trợ thủ lặp lại (Builder's Apprentice, Lab Assistant).
// Mô hình (spec mục 6): mỗi lượt trợ thủ làm 1 giờ, trong lượt đó nâng cấp chạy nhanh gấp
// (1 + workRate) lần; các lượt cách nhau 23 giờ. Con số 23 giờ lấy từ nguồn bên thứ ba.

export const HELPER_CYCLE_SECONDS = 23 * 3600;
export const HELPER_SESSION_SECONDS = 3600;

// Trả về số giây (làm tròn lên) kể từ lúc export tới khi nâng cấp xong.
// remaining: số giây còn lại theo game; workRate: số giờ trợ thủ trừ thêm mỗi lượt;
// cooldown: số giây tới lượt làm kế tiếp của trợ thủ.
export function helperFinishSeconds({ remaining, workRate, cooldown }) {
  if (!(remaining > 0)) return 0;
  if (!(workRate > 0) || !Number.isFinite(remaining)) return remaining;
  const boostedRate = 1 + workRate;
  const firstCooldown = Number.isFinite(cooldown) && cooldown > 0 ? cooldown : 0;
  let t = 0; // thời điểm đang xét, tính bằng giây kể từ lúc export
  let work = remaining; // khối lượng còn lại, đo bằng số giây chạy ở tốc độ thường
  // Lượt đầu tiên xét là lượt trước đó (bắt đầu từ 23 giờ trước mốc cooldown): nó có thể còn đang chạy.
  for (let start = firstCooldown - HELPER_CYCLE_SECONDS; ; start += HELPER_CYCLE_SECONDS) {
    const end = start + HELPER_SESSION_SECONDS;
    if (end <= 0) continue;
    const sessionStart = Math.max(start, 0);
    // Tốc độ thường cho tới đầu lượt.
    if (work <= sessionStart - t) return Math.ceil(t + work);
    work -= sessionStart - t;
    t = sessionStart;
    // Tốc độ tăng cho tới hết lượt.
    const boostedWork = (end - t) * boostedRate;
    if (work <= boostedWork) return Math.ceil(t + work / boostedRate);
    work -= boostedWork;
    t = end;
  }
}
