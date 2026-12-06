# Tô dòng sắp xong — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dòng có đếm ngược được tô vàng khi mốc còn ≤ 8 giờ và tô đỏ khi còn ≤ 2 giờ, ở cả Dòng thời gian và thẻ acc, và tự đổi màu khi qua mốc.

**Architecture:**
- Hàm thuần `urgency(msLeft)` cùng hai hằng số `SOON_MS` và `NEAR_MS` nằm trong `js/status.js`, có unit test.
- `js/app.js` gắn class `near` hoặc `soon` lên `.row` lúc vẽ dòng. `tick()` cập nhật class này mỗi giây cùng với chữ đếm ngược.
- `style.css` vẽ vạch và nền bằng `::before` tràn ra lề 8px mỗi bên, để chữ trong dòng vẫn thẳng hàng với dòng thường.

**Tech Stack:** HTML, CSS, JavaScript ES modules; `node:test` cho unit test; Playwright (MCP) hoặc DevTools để kiểm tra trên trình duyệt.

**Spec:** `docs/superpowers/specs/2026-12-06-coc-timer-design.md`, mục 7 (`urgency`), 11.1 (tô dòng sắp xong), 11.3, 11.4, 11.5 và 15.

---

**Quy ước:**
- Mọi lệnh chạy tại thư mục gốc dự án `/Users/tringuyen/Desktop/learns/coc-timer`, trên nhánh `feat/coc-timer`.
- Comment trong code viết tiếng Việt; tên biến và hàm viết tiếng Anh.
- Commit theo đúng lệnh ở bước cuối mỗi task, giữ nguyên dòng attribution ở cuối message.
- Trước khi làm: `npm test` ra 127 test pass.

## Cấu trúc file

| File | Thay đổi | Trách nhiệm |
|---|---|---|
| `js/status.js` | Sửa | Thêm `SOON_MS`, `NEAR_MS`, `urgency(msLeft)`: mức gần của một mốc |
| `tests/status.test.js` | Sửa | Test các điểm biên của `urgency` |
| `js/app.js` | Sửa | `markUrgency(row, msLeft)`; gọi trong `timelineRow`, `cardRow`, `tick` |
| `style.css` | Sửa | Vạch, nền và màu chữ đếm ngược cho `.row.near`, `.row.soon` |
| `README.md` | Sửa | Ghi ý nghĩa màu và chỗ đổi mốc |

Không thêm hay bớt file của app, nên không sửa `ASSETS` hay `CACHE` trong `sw.js`.

---

### Task 1: Hàm `urgency` và hai mốc trong `js/status.js`

**Files:**
- Modify: `js/status.js:1` (comment đầu file) và cuối file (sau hàm `upcoming`)
- Test: `tests/status.test.js:5` (dòng import) và cuối file

- [ ] **Step 1: Viết test (chưa chạy được)**

Trong `tests/status.test.js`, sửa dòng import ở dòng 5 thành:

```js
import { slotStatus, assignedItem, attention, upcoming, urgency, SOON_MS, NEAR_MS } from '../js/status.js';
```

Thêm vào cuối file:

```js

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
```

- [ ] **Step 2: Chạy test, xác nhận lỗi**

Run: `node --test tests/status.test.js`
Expected: FAIL với `SyntaxError: The requested module '../js/status.js' does not provide an export named ...` (tên export có thể là `NEAR_MS`, `SOON_MS` hoặc `urgency`).

- [ ] **Step 3: Viết code**

Trong `js/status.js`, sửa comment ở dòng 1 thành:

```js
// Tình trạng của một snapshot tại thời điểm now (ms): chỗ trống, việc cần làm, sự kiện sắp tới; và mức gần của một mốc.
```

Thêm vào cuối file (sau hàm `upcoming`):

```js

export const SOON_MS = 2 * 3600 * 1000; // còn ≤ 2 giờ: mức "sắp xong"
export const NEAR_MS = 8 * 3600 * 1000; // còn ≤ 8 giờ: mức "chuẩn bị"

// Mức gần của một mốc sắp tới, với msLeft = at − now (spec mục 7): 'soon', 'near' hoặc null.
export function urgency(msLeft) {
  if (msLeft <= SOON_MS) return 'soon';
  if (msLeft <= NEAR_MS) return 'near';
  return null;
}
```

- [ ] **Step 4: Chạy test, xác nhận qua**

Run: `node --test tests/status.test.js`
Expected: PASS, có thêm suite `urgency` với 4 test.

- [ ] **Step 5: Chạy toàn bộ test**

Run: `npm test`
Expected: `ℹ tests 131`, `ℹ pass 131`, `ℹ fail 0`.

- [ ] **Step 6: Commit**

```bash
git add js/status.js tests/status.test.js
git commit -F - <<'EOF'
feat: urgency() cho biết mốc còn ≤ 8 giờ hay ≤ 2 giờ

Hàm thuần trong js/status.js với hai hằng số NEAR_MS (8 giờ) và SOON_MS
(2 giờ), có test các điểm biên (spec mục 7 và 15).

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 2: Tô dòng ở giao diện

**Files:**
- Modify: `js/app.js:3` (import), `js/app.js:72-77` (thêm hàm sau `countdown`), `js/app.js:202-212` (`timelineRow`), `js/app.js:244-255` (`cardRow`), `js/app.js:435-447` (`tick`)
- Modify: `style.css:117` (thêm sau dòng `.what .acc { … }`)

Số dòng tính trước khi sửa; mỗi bước có đoạn code gốc để tìm đúng chỗ.

- [ ] **Step 1: Import `urgency`**

Trong `js/app.js`, sửa dòng 3 thành:

```js
import { slotStatus, assignedItem, attention, upcoming, urgency } from './status.js';
```

- [ ] **Step 2: Thêm `markUrgency` ngay sau hàm `countdown`**

Hàm `countdown` hiện tại (giữ nguyên):

```js
// Chữ đếm ngược; tick() cập nhật mỗi giây dựa vào data-at.
function countdown(at, now) {
  const node = el('span', 'left', formatDuration(at - now));
  node.dataset.at = String(at);
  return node;
}
```

Thêm ngay sau nó:

```js

// Tô dòng theo mức gần của mốc (spec mục 11.1): class 'near' hoặc 'soon' trên .row.
function markUrgency(row, msLeft) {
  const level = urgency(msLeft);
  row.classList.toggle('near', level === 'near');
  row.classList.toggle('soon', level === 'soon');
}
```

- [ ] **Step 3: Tô dòng ở Dòng thời gian**

Trong `timelineRow`, sửa hai dòng cuối:

```js
  row.append(el('span', 'time', (estimated ? '~' : '') + formatClock(event.at)), what, countdown(event.at, now));
  return row;
```

thành:

```js
  row.append(el('span', 'time', (estimated ? '~' : '') + formatClock(event.at)), what, countdown(event.at, now));
  markUrgency(row, event.at - now);
  return row;
```

- [ ] **Step 4: Tô mục chưa xong trên thẻ acc**

Trong `cardRow`, sửa nhánh `else`:

```js
  } else {
    const when = (item.estimated ? '~' : '') + formatDateTime(item.endAt, now);
    row.append(name, countdown(item.endAt, now), el('span', 'when', when));
  }
```

thành:

```js
  } else {
    const when = (item.estimated ? '~' : '') + formatDateTime(item.endAt, now);
    row.append(name, countdown(item.endAt, now), el('span', 'when', when));
    markUrgency(row, item.endAt - now);
  }
```

Mục đã xong (nhánh `if`) giữ nguyên, không tô.

- [ ] **Step 5: `tick()` cập nhật class cùng chữ đếm ngược**

Trong `tick`, sửa vòng lặp:

```js
  for (const node of document.querySelectorAll('[data-at]')) {
    node.textContent = formatDuration(Number(node.dataset.at) - now);
  }
```

thành:

```js
  for (const node of document.querySelectorAll('[data-at]')) {
    const left = Number(node.dataset.at) - now;
    node.textContent = formatDuration(left);
    // Chữ đếm ngược chỉ nằm trong .row (timelineRow, cardRow).
    markUrgency(node.closest('.row'), left);
  }
```

- [ ] **Step 6: CSS**

Trong `style.css`, ngay sau dòng 117:

```css
.what .acc { display: block; font-size: 13px; color: var(--muted); }
```

thêm:

```css

/* Dòng sắp xong (spec mục 11.1). Vạch và nền vẽ bằng ::before, tràn ra lề 8px mỗi bên,
   nên chữ trong dòng vẫn thẳng hàng với dòng thường. Nền là --warn và --danger pha trong suốt. */
.row.near, .row.soon { position: relative; isolation: isolate; }
.row.near::before, .row.soon::before {
  content: '';
  position: absolute;
  inset: 0 -8px;
  z-index: -1;
  border-left: 3px solid var(--warn);
  background: rgb(251 191 36 / 0.1);
}
.row.soon::before { border-left-color: var(--danger); background: rgb(248 113 113 / 0.18); }
.row.near .left { color: var(--warn); }
.row.soon .left { color: var(--danger); font-weight: 600; }
```

- [ ] **Step 7: Kiểm tra cú pháp và test**

Run: `node --check js/app.js && npm test`
Expected: không có lỗi cú pháp; `ℹ tests 131`, `ℹ pass 131`, `ℹ fail 0`.

- [ ] **Step 8: Kiểm tra trên trình duyệt: class đúng mốc, chữ thẳng hàng**

Chạy `npm start` (nếu chưa chạy), mở `http://localhost:8080`, đợi chân trang báo "Đã kiểm tra dữ liệu mới của acc mặc định…". Ở chế độ Dòng thời gian, chạy trong console (hoặc `browser_evaluate` của Playwright):

```js
() => {
  const rows = [...document.querySelectorAll('.row')].filter((row) => row.querySelector('[data-at]'));
  const classOk = rows.every((row) => {
    const left = Number(row.querySelector('[data-at]').dataset.at) - Date.now();
    const expected = left <= 2 * 3600e3 ? 'soon' : left <= 8 * 3600e3 ? 'near' : '';
    const actual = row.classList.contains('soon') ? 'soon' : row.classList.contains('near') ? 'near' : '';
    return expected === actual;
  });
  const timeLefts = new Set(rows.map((row) => Math.round(row.querySelector('.time').getBoundingClientRect().left)));
  return { rows: rows.length, classOk, aligned: timeLefts.size === 1 };
}
```

Expected: `rows` > 0, `classOk: true`, `aligned: true`.

Bấm "Theo acc", chạy lại đoạn đầu (bỏ phần `aligned`, vì dòng trên thẻ không có cột `.time`):

```js
() => [...document.querySelectorAll('.row')]
  .filter((row) => row.querySelector('[data-at]'))
  .every((row) => {
    const left = Number(row.querySelector('[data-at]').dataset.at) - Date.now();
    const expected = left <= 2 * 3600e3 ? 'soon' : left <= 8 * 3600e3 ? 'near' : '';
    const actual = row.classList.contains('soon') ? 'soon' : row.classList.contains('near') ? 'near' : '';
    return expected === actual;
  })
```

Expected: `true`. Console không có lỗi.

- [ ] **Step 9: Kiểm tra đổi màu khi qua mốc mà không vẽ lại**

Dùng Playwright (`browser_run_code_unsafe`). Đồng hồ của trang lùi 3 giờ, nên mọi mốc xa thêm 3 giờ và dòng đầu tiên chưa ở mức `soon`. Sau đó tua tới lúc dòng đầu còn 2 giờ trừ 1 phút. Dòng đầu là mốc gần nhất, nên khi tua không có mốc nào qua và trang không vẽ lại; class phải đổi nhờ `tick()`.

```js
async (page) => {
  await page.clock.install({ time: Date.now() - 3 * 3600e3 });
  await page.goto('http://localhost:8080/');
  await page.click('[data-view="timeline"]');
  await page.waitForSelector('#timeline .row');
  const first = page.locator('#timeline .row').first();
  const before = await first.evaluate((row) => {
    row.dataset.marker = '1';
    return { cls: row.className, left: Number(row.querySelector('[data-at]').dataset.at) - Date.now() };
  });
  await page.clock.fastForward(before.left - 2 * 3600e3 + 60e3);
  const after = await first.evaluate((row) => ({ cls: row.className, sameNode: row.dataset.marker === '1' }));
  return { before, after };
}
```

Expected: `before.cls` là `"row near"` hoặc `"row"`; `after.cls` là `"row soon"`; `after.sameNode` là `true`.

Nếu `sameNode` là `false`, xem lần tua có qua nửa đêm không: sang ngày mới thì `tick()` cố ý vẽ lại toàn bộ. Khi đó chạy lại vào giờ khác.

Đồng hồ giả vẫn còn sau khi tải lại trang. Sau bước này, đóng trình duyệt (`browser_close`) rồi mở lại để các bước sau dùng giờ thật.

- [ ] **Step 10: Xem giao diện**

Chụp màn hình ở khổ 390px và 1280px, cả hai chế độ xem. Kiểm tra:
- Dòng mức `near` có vạch vàng và nền vàng nhạt, dòng mức `soon` có vạch đỏ và nền đỏ đậm hơn.
- Vạch nằm ở lề trái ngoài chữ; chữ của dòng được tô thẳng hàng với dòng thường.
- Đường kẻ dưới mỗi dòng vẫn còn.

- [ ] **Step 11: Commit**

```bash
git add js/app.js style.css
git commit -F - <<'EOF'
feat: tô vàng dòng còn ≤ 8 giờ, tô đỏ dòng còn ≤ 2 giờ

Dòng có đếm ngược ở Dòng thời gian và mục chưa xong trên thẻ acc được gắn
class near/soon theo urgency(); tick() cập nhật class mỗi giây nên dòng đổi
màu khi qua mốc mà không cần vẽ lại. Vạch và nền tràn ra lề để chữ vẫn thẳng
hàng (spec mục 11.1, 11.3, 11.4, 11.5).

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 3: README

**Files:**
- Modify: `README.md:10` (thêm gạch đầu dòng sau dòng **Theo acc**)

- [ ] **Step 1: Thêm mô tả tính năng**

Trong `README.md`, ngay sau gạch đầu dòng bắt đầu bằng `- **Theo acc:**` (dòng 10), thêm:

```markdown
- **Tô dòng sắp xong:** dòng còn ≤ 8 giờ có vạch và nền vàng, dòng còn ≤ 2 giờ có vạch và nền đỏ, số đếm ngược màu đỏ in đậm. Áp dụng ở cả Dòng thời gian và thẻ acc, màu tự đổi khi qua mốc. Muốn đổi mốc thì sửa `NEAR_MS` và `SOON_MS` trong `js/status.js`.
```

- [ ] **Step 2: Kiểm tra**

Run: `grep -n "Tô dòng sắp xong" README.md`
Expected: đúng một dòng, nằm ngay sau dòng `- **Theo acc:** …`.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -F - <<'EOF'
docs: README ghi ý nghĩa màu tô dòng sắp xong

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

## Kiểm chứng cuối

- `npm test`: `ℹ tests 131`, `ℹ pass 131`, `ℹ fail 0`.
- Bước 8, 9 và 10 của Task 2 đều đạt; console không có lỗi.
- `git status --short` sạch; `git log --oneline -3` có 3 commit của Task 1, 2 và 3.
