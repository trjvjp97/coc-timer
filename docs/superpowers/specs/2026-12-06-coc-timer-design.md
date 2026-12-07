# CoC Timer — Thiết kế

- Ngày: 2026-12-06
- Trạng thái: thiết kế đã được duyệt trong buổi brainstorming

## 1. Mục tiêu

Web app theo dõi thời gian nâng cấp trong Clash of Clans cho nhiều acc. Người dùng dán JSON xuất từ game (Settings → More Settings → Data Export → Copy). App cho biết còn bao lâu thì xong từng công trình, nghiên cứu, linh thú…, đồng thời hiện chỗ đang trống, trợ thủ và Clock Tower. App là web tĩnh deploy lên GitHub Pages, dữ liệu lưu trong trình duyệt của từng máy, dùng được cả trên điện thoại lẫn màn hình rộng.

Tiêu chí hoàn thành:

1. Dán được JSON export. App lưu theo tag; import lại cùng tag thì thay bản cũ nếu bản mới có `timestamp` mới hơn.
2. Có hai chế độ xem: Dòng thời gian (mặc định) và Theo acc. Chuyển qua lại được và app nhớ lựa chọn.
3. Giờ xong tính theo mục 5. Mục có trợ thủ gán lặp lại được ước tính theo mục 6.
4. Hiện chỗ trống (thợ làng chính, thợ Builder Base, Lab, Pet House, Star Lab), trợ thủ (lượt mới, gán việc) và Clock Tower.
5. Tên mục lấy từ bộ dữ liệu clash-of-clans-data lúc chạy, có cache. ID chưa biết hiện dạng `#<ID>`.
6. Cài được lên màn hình chính như app (PWA). Sau lần mở đầu, xem được dữ liệu đã lưu khi không có mạng.
7. `npm test` chạy qua hết. Chạy thử trên trình duyệt không có lỗi console.
8. README hướng dẫn chạy trên máy và deploy lên GitHub Pages.
9. Hai acc mặc định của người dùng (Main account, Sub account) ghi trong `accounts.json` của repo. Mở web trên máy nào cũng tự tải bản export mới nhất từ link jstash của hai acc đó (mục 9.1).

## 2. Phạm vi

Ngoài phạm vi (YAGNI): đồng bộ giữa các máy, thông báo hoặc nhắc lịch (push, file `.ics`), ảnh và icon của game, gợi ý nên nâng gì tiếp, chi phí và tài nguyên, tường, trang bị anh hùng, xử lý potion và Gear Up (xem mục 14), đa ngôn ngữ, giao diện sáng.

## 3. Kiến trúc

HTML/CSS/JS thuần với ES modules: không có bước build, không có dependency. Mọi đường dẫn đều là đường dẫn tương đối (`./...`) để app chạy được dưới đường dẫn con `https://<user>.github.io/<repo>/`.

```
index.html                markup: thanh trên, 2 chế độ xem, hộp thoại Nhập JSON, chân trang
style.css                 nền tối, ưu tiên điện thoại, màn rộng chia cột
js/parse.js               JSON export → snapshot (mục đang chạy, trợ thủ, sức chứa, Clock Tower)
js/estimate.js            ước tính giờ xong khi có trợ thủ
js/status.js              snapshot + thời điểm hiện tại → chỗ trống, việc cần làm, sự kiện sắp tới
js/names.js               tải, rút gọn và cache bảng ID → tên; đặt tên cho mục
js/accounts.js            danh sách acc trong localStorage: thêm, thay, đổi tên, xoá
js/remote.js              đọc accounts.json, tải bản export mới nhất từ các link trong đó, chọn acc cần lưu hoặc xoá
js/format.js              định dạng thời lượng, giờ, nhãn ngày, "cập nhật … trước"
js/app.js                 điểm vào: nối DOM, nhập JSON, vẽ 2 chế độ xem, đồng hồ mỗi giây, đăng ký service worker
sw.js                     service worker (đặt ở gốc để scope bao trùm cả app)
manifest.webmanifest      PWA manifest
icons/                    icon.svg (nguồn), icon-192.png, icon-512.png, apple-touch-icon.png (180×180)
accounts.json             danh sách acc mặc định: tên và link JSON public (jstash)
tests/*.test.js           unit test cho parse, estimate, status, names, accounts, remote, format, và danh sách ASSETS của sw.js
tests/fixtures/export.json  JSON export mẫu, tag thật đã thay bằng #TEST0001
package.json              "type": "module"; scripts: start = npx --yes serve@14 -l 8080 . ; test = node --test
.nojekyll                 tắt Jekyll trên GitHub Pages
.gitignore                .DS_Store
README.md                 tính năng, cách lấy JSON, chạy trên máy, deploy, cài lên điện thoại
```

`js/status.js` là module được tách thêm so với bản kiến trúc trình bày lúc brainstorming. Mục đích là để logic phụ thuộc thời điểm hiện tại (chỗ trống, việc cần làm, sự kiện) có unit test riêng, không nằm trong `app.js`.

Quan hệ phụ thuộc:
- `app.js` dùng mọi module còn lại.
- `parse.js` dùng `estimate.js`.
- `status.js` làm việc trên snapshot do `parse.js` tạo ra, chỉ import hằng số ID trợ thủ từ `parse.js`.
- `accounts.js` dùng `isExport` của `parse.js` để lọc dữ liệu hỏng.
- `remote.js` dùng `readExport` của `parse.js` để kiểm tra dữ liệu tải về.
- `names.js`, `format.js` và `estimate.js` không phụ thuộc module nào.

Luồng dữ liệu:

1. Người dùng dán JSON. `parse.readExport` kiểm tra, `accounts.importExport` lưu nguyên bản export theo tag.
2. Khi vẽ, `parse.buildSnapshot` biến mỗi bản export thành snapshot. Giờ xong là mốc tuyệt đối (ms).
3. `status.js` tính chỗ trống, việc cần làm và sự kiện sắp tới tại thời điểm `now`.
4. `names.js` đổi ID thành tên lúc hiển thị.
5. Mỗi giây, `app.js` chỉ cập nhật chữ đếm ngược. Khi có mốc vừa qua thì vẽ lại toàn bộ (mục 11.5).

App lưu nguyên bản export chứ không lưu kết quả đã tính. Nhờ vậy, khi cách tính thay đổi, dữ liệu đã nhập cũng được tính lại mà không phải dán lại JSON.

## 4. Định dạng JSON export

Những điểm đã biết, rút ra từ JSON mẫu và từ code của các web cùng đọc định dạng này:

- `tag`: tag người chơi, ví dụ `"#TEST0001"`. JSON không có tên người chơi.
- `timestamp`: thời điểm export, tính bằng giây Unix.
- Các mảng mục (`buildings`, `units`, `heroes`, …) có phần tử dạng `{ data, lvl, cnt?, timer?, helper_recurrent?, weapon?, types? }`:
  - `data`: ID của mục.
  - `lvl`: level hiện tại, đếm từ 1 đúng như trong game.
  - `cnt`: số lượng mục cùng level, mặc định là 1.
  - `timer`: số giây còn lại của lượt nâng cấp đang chạy, tính tại `timestamp`. Mục đang nâng cấp luôn đứng riêng thành một phần tử, không gộp `cnt`.
  - `helper_recurrent: true`: mục đang được gán trợ thủ lặp lại.
  - `weapon`: level vũ khí, chỉ có ở Town Hall.
  - `types`: chỉ có ở Crafting Station, dạng `[{ data, modules: [{ data, lvl, timer? }] }]`.
- `helpers`: `[{ data, lvl, helper_cooldown? }]`. `helper_cooldown` là số giây còn lại tới lượt làm việc kế tiếp, tính tại `timestamp`.
- `boosts`: `{ clocktower_cooldown? }`, là số giây còn lại tới khi Clock Tower dùng lại được.
- Các key khác (`decos`, `obstacles`, `house_parts`, `skins`, `emotes`, …) bị bỏ qua, trừ khi chúng chứa phần tử có `timer` (mục 5.2).

ID dùng trong logic:

| ID | Tên |
|---|---|
| 1000001 | Town Hall |
| 1000015 | Builder's Hut |
| 1000064 | B.O.B's Hut |
| 1000065 | B.O.B Control (có thể nằm ở `buildings` hoặc `buildings2`) |
| 1000068 | Pet House |
| 1000097 | Crafting Station |
| 1000034 | Builder Hall |
| 1000046 | Star Laboratory |
| 1000078 | O.T.T.O's Outpost |
| 93000000 | Builder's Apprentice |
| 93000001 | Lab Assistant |

## 5. Đọc JSON (`js/parse.js`)

### 5.1 Kiểm tra

`readExport(text, now = Date.now())` dùng cho cả JSON dán vào lẫn JSON tải từ link (mục 9.1), trả về một trong các giá trị sau:

- `{ ok: true, value }`: `value` là object, có `tag` là chuỗi khớp `/^#[0-9A-Z]{3,}$/` và có `timestamp` là số nguyên dương, không quá 8.64e12 (giới hạn của `Date`, tính bằng giây). Timestamp lớn hơn là dữ liệu hỏng, hiển thị thành "NaN" và làm phép tính ms mất chính xác.
- `{ ok: false, error: 'json' }`: `text` (đã trim) không parse được bằng `JSON.parse`.
- `{ ok: false, error: 'format' }`: parse được nhưng không thỏa điều kiện của `value`, hoặc chuỗi (đã trim) dài quá 256 KB. Export thật chỉ khoảng 10 KB; chuỗi quá lớn làm app chạy rất chậm nên bị từ chối mà không parse.
- `{ ok: false, error: 'future' }`: `timestamp * 1000` lớn hơn `now` quá 24 giờ (dữ liệu hỏng, nhầm ms thành giây, hoặc giờ máy sai). Nếu lưu bản này thì mọi bản thật về sau đều bị coi là cũ hơn và acc bị khoá.

`buildSnapshot(value)` giả định `value` đã hợp lệ. Các trường thiếu hoặc sai kiểu bên trong được bỏ qua chứ không làm hàm lỗi.

### 5.2 Phân nhóm

| Key | `base` | `slot` | Trợ thủ có thể gán |
|---|---|---|---|
| `buildings`, `traps`, `heroes`, `guardians` | `home` | `builder` | 93000000 |
| `units`, `spells`, `siege_machines` | `home` | `lab` | 93000001 |
| `pets` | `home` | `pet` | — |
| `buildings2`, `traps2`, `heroes2` | `builder` | `bbBuilder` | — |
| `units2` | `builder` | `starLab` | — |
| Key khác là mảng (trừ `helpers`) | `other` | `null` | — |

Bảng chỉ xét key của chính nó (`Object.hasOwn`). Vì vậy key trùng tên thuộc tính của `Object.prototype`, như `constructor` hay `__proto__`, cũng vào nhóm `other`.

### 5.3 Mục đang chạy

Với mỗi phần tử là object có `data` là số nguyên và `timer` là số lớn hơn 0 và không quá 1 năm (365 × 24 × 3600 giây), app tạo một item. Nâng cấp dài nhất trong game chỉ khoảng 20 ngày. Timer lớn hơn 1 năm là dữ liệu hỏng, và nếu kèm trợ thủ thì còn làm vòng lặp ước tính ở mục 6 chạy rất lâu hoặc không dừng, nên bị bỏ qua. Mỗi item gồm:

| Trường | Giá trị |
|---|---|
| `key` | Chuỗi duy nhất trong snapshot, ví dụ `buildings:3` hoặc `buildings:4:1:2` (module Crafting Station) |
| `section` | Key chứa phần tử |
| `base`, `slot` | Theo bảng 5.2 |
| `id` | `data` |
| `parentId` | ID của loại phòng thủ (với module Crafting Station), còn lại là `null` |
| `level` | `lvl` nếu là số nguyên, ngược lại là 0 |
| `weapon` | `weapon` nếu là số (chỉ Town Hall), ngược lại là `null` |
| `rawEndAt` | `(timestamp + timer) * 1000` |
| `endAt` | Bằng `rawEndAt`, hoặc là giờ ước tính (mục 5.6) |
| `estimated` | `true` nếu `endAt` là giờ ước tính |
| `helperId` | ID trợ thủ nếu `helper_recurrent === true` và nhóm có trợ thủ (bảng 5.2), ngược lại là `null` |

Thứ tự item theo đúng thứ tự xuất hiện trong JSON.

### 5.4 Crafting Station

Phần tử `buildings` có `types` là mảng: với mỗi `types[t].modules[m]` có `timer > 0`, tạo item với `id = module.data`, `parentId = types[t].data`, `level = module.lvl`, nhóm `home`/`builder`. Bản thân phần tử Crafting Station nếu có `timer` thì là một item bình thường.

### 5.5 Thông tin acc và sức chứa

- `townHall`: `lvl` của phần tử 1000001 trong `buildings`, không có thì là `null`. `townHallWeapon`: `weapon` của phần tử đó nếu là số, ngược lại là `null`.
- `builderHall`: `lvl` của phần tử 1000034 trong `buildings2`, không có thì là `null`.
- `capacity.builders`: tổng `cnt` (mặc định 1) của các phần tử 1000015 trong `buildings`, cộng 1 nếu acc có thợ B.O.B. Acc có thợ B.O.B khi `buildings` có 1000064 hoặc 1000065, hoặc khi `buildings2` có 1000065 với `lvl ≥ 5`.
- `capacity.bbBuilders`: 0 nếu `builderHall` là `null`. Bằng 2 nếu `buildings2` có 1000078 hoặc `builderHall ≥ 6`. Ngược lại bằng 1.
- `capacity.hasPetHouse`: `buildings` có 1000068. `capacity.hasStarLab`: `buildings2` có 1000046.

### 5.6 Trợ thủ, Clock Tower và ước tính

- `helpers`: với mỗi phần tử có `data` là số, tạo `{ id, level, readyAt, assignedKey }`:
  - `level`: `lvl` nếu là số nguyên không âm, ngược lại là 0.
  - `readyAt`: `(timestamp + helper_cooldown) * 1000` nếu `helper_cooldown` lớn hơn 0 và không quá 1 năm, ngược lại là `null` (có lượt ngay). Giá trị lớn hơn 1 năm là dữ liệu hỏng nên bị bỏ qua (nếu dùng thì giờ hiển thị thành "NaN").
  - `assignedKey`: `key` của item đầu tiên có `helperId` bằng `id` của trợ thủ này, không có thì là `null`.
- `clockTowerReadyAt`: `(timestamp + boosts.clocktower_cooldown) * 1000` nếu key này là số từ 0 tới 1 năm, ngược lại là `null`.
- Ước tính: với item có `helperId`, tìm trợ thủ cùng ID trong `helpers`. Nếu có, `level > 0`, và thời gian còn lại `remaining = rawEndAt / 1000 − timestamp` nằm trong khoảng (0, 1 năm], thì đặt `endAt = (timestamp + helperFinishSeconds({ remaining, workRate: level, cooldown: helper_cooldown ?? 0 })) * 1000` và `estimated = true`. Với dữ liệu hợp lệ, `remaining` đúng bằng `timer`; điều kiện này chặn vòng lặp ước tính khỏi giá trị khổng lồ do sai số làm tròn. Các trường hợp còn lại giữ `endAt = rawEndAt`.

### 5.7 Snapshot

```js
{
  tag, exportedAt,                // exportedAt = timestamp * 1000
  townHall, townHallWeapon, builderHall,
  items: [/* mục 5.3 */],
  helpers: [/* mục 5.6 */],
  clockTowerReadyAt,
  capacity: { builders, bbBuilders, hasPetHouse, hasStarLab },
}
```

## 6. Ước tính trợ thủ (`js/estimate.js`)

Hằng số: `HELPER_CYCLE_SECONDS = 23 * 3600`, `HELPER_SESSION_SECONDS = 3600`.

`helperFinishSeconds({ remaining, workRate, cooldown })` trả về số giây (làm tròn lên) kể từ lúc export tới khi nâng cấp xong:

- `remaining ≤ 0`: trả về 0. `workRate ≤ 0`: trả về `remaining`.
- Lượt làm của trợ thủ bắt đầu tại `s_k = cooldown − CYCLE + k·CYCLE` với k = 0, 1, 2, …, mỗi lượt kéo dài `SESSION` giây. Lượt k = 0 là lượt trước đó: nó còn đang chạy lúc export khi `cooldown > CYCLE − SESSION`. Chỉ phần thời gian sau mốc 0 được tính.
- Ngoài lượt làm, nâng cấp chạy với tốc độ 1. Trong lượt làm, tốc độ là `1 + workRate`. Kết quả là thời điểm nhỏ nhất mà tổng tiến độ bằng `remaining`.
- `workRate` lấy bằng level của trợ thủ, khớp với cột `workRate` trong bộ dữ liệu ở mọi level của Builder's Apprentice và Lab Assistant.

Ca kiểm thử:

| remaining | workRate | cooldown | Kết quả | Ghi chú |
|---|---|---|---|---|
| 275691 | 2 | 50352 | 254091 | Blacksmith trong JSON mẫu, 3 lượt |
| 125857 | 1 | 50352 | 122257 | Baby Dragon (lab) trong JSON mẫu, 1 lượt |
| 3600 | 1 | 0 | 1800 | Lượt bắt đầu ngay |
| 10000 | 1 | 82000 | 7200 | Lượt trước còn chạy 2800 giây |
| 5000 | 0 | 100 | 5000 | Không có tốc độ |
| 0 | 2 | 100 | 0 | Đã xong |

## 7. Trạng thái theo thời điểm (`js/status.js`)

Các hàm dưới đây, trừ `urgency`, nhận `(snapshot, now)`, với `now` tính bằng ms. Một item là "chưa xong" khi `endAt > now`.

`slotStatus(snapshot, now)` trả về:

- `builders`: `{ total, busy, free }`, trong đó `total = capacity.builders`, `busy` là số item `slot === 'builder'` chưa xong, và `free = max(0, total − busy)`.
- `bbBuilders`: như trên với `slot === 'bbBuilder'`. Là `null` khi `capacity.bbBuilders === 0`.
- `lab`: `{ busy }`, `busy` là `true` khi có item `slot === 'lab'` chưa xong.
- `pet`: `{ busy }` như trên. Là `null` khi `!capacity.hasPetHouse`.
- `starLab`: `{ busy }` như trên. Là `null` khi `!capacity.hasStarLab`.

`attention(snapshot, now)` trả về danh sách việc cần làm, theo đúng thứ tự sau:

1. `{ kind: 'done', item }`: mỗi item đã xong, xếp theo `endAt` tăng dần.
2. `{ kind: 'free', slot: 'builder' | 'bbBuilder', count }`: khi `free > 0`.
3. `{ kind: 'idle', slot: 'lab' | 'pet' | 'starLab' }`: khi chỗ đó tồn tại và không bận.
4. `{ kind: 'helper-unassigned', helperId }`: Builder's Apprentice hoặc Lab Assistant có trong `helpers`, nhưng `assignedKey === null` hoặc mục được gán đã xong (khi đó trợ thủ không còn việc để làm).
5. `{ kind: 'helper-turn', helperIds }`: gom các trợ thủ khác 93000000 và 93000001 có `readyAt === null` hoặc `readyAt ≤ now`. Chỉ có mục này khi danh sách không rỗng.
6. `{ kind: 'clocktower' }`: khi `clockTowerReadyAt !== null` và `clockTowerReadyAt ≤ now`.

`upcoming(snapshot, now)` trả về các sự kiện có `at > now`, xếp theo `at` tăng dần. Khi trùng `at` thì giữ thứ tự: item theo thứ tự trong snapshot, rồi tới `helper-turn`, rồi tới `clocktower`.

- `{ at: item.endAt, kind: 'item', item }`.
- `{ at: readyAt, kind: 'helper-turn', helperIds }`: gom các trợ thủ khác 93000000 và 93000001 theo cùng `readyAt`.
- `{ at: clockTowerReadyAt, kind: 'clocktower' }`.

Builder's Apprentice và Lab Assistant không sinh sự kiện "lượt mới", vì khi được gán lặp lại thì chúng tự làm, không cần người dùng thao tác.

`urgency(msLeft)` không nhận snapshot. Hàm cho biết một mốc sắp tới đã gần tới đâu, với `msLeft = at − now`, để giao diện tô dòng (mục 11.1):

- `'soon'` khi `msLeft ≤ SOON_MS`, kể cả khi `msLeft ≤ 0`.
- `'near'` khi `SOON_MS < msLeft ≤ NEAR_MS`.
- `null` khi `msLeft > NEAR_MS`.

`SOON_MS` (2 giờ) và `NEAR_MS` (8 giờ) là hằng số export từ `status.js`. Muốn đổi mốc thì sửa hai hằng số này.

## 8. Tên mục (`js/names.js`)

### 8.1 Nguồn

Gói npm `clash-of-clans-data` (license MIT, mã nguồn ở repo GitHub `chiefpansancolt/clash-of-clans-data`), đọc qua jsDelivr. Mỗi mục là một file JSON trong `data/`, có `dataId` và `name`. Module của Crafting Station nằm trong mảng `modules`.

App không đọc thẳng repo GitHub qua jsDelivr (`cdn.jsdelivr.net/gh/...`). Repo nặng 72 MB, vượt giới hạn 50 MB của jsDelivr, nên khi chạy thử có file trả 200, có file trả 403. Gói npm thì tải được đủ cả 197 file, và URL có số phiên bản nên nội dung không bao giờ đổi.

### 8.2 Tải

1. `fetchLatestVersion(fetchFn)`: `GET https://data.jsdelivr.com/v1/packages/npm/clash-of-clans-data/resolved?specifier=latest` với `{ cache: 'no-cache' }`, đọc `version`. Thiếu `version`, hoặc `version` có ký tự ngoài `0-9 A-Z a-z . + -` (ví dụ `/`, `?`, `#` làm đổi đường dẫn URL) thì báo lỗi.
2. `fetchGameData(version, fetchFn)`: `GET https://data.jsdelivr.com/v1/packages/npm/clash-of-clans-data@<version>?structure=flat`, lấy `files[].name` có dạng `/data/home/...json` hoặc `/data/builder/...json`, bỏ `/data/home/hero-equipment/` và `/data/builder/leagues/`. Với bản 0.19.1 còn 197 file.
3. Tải từng file từ `https://cdn.jsdelivr.net/npm/clash-of-clans-data@<version><name>`, tối đa 8 request cùng lúc. URL có số phiên bản nên để trình duyệt cache bình thường.
4. Thất bại khi bước 2 lỗi, khi danh sách file rỗng, hoặc khi hơn 10% số file ở bước 3 lỗi. File lỗi lẻ tẻ thì bỏ qua.
5. Trả về `extractGameData(objects)` (với `objects` theo đúng thứ tự file) cộng thêm `complete`: là `false` khi có file lỗi lẻ tẻ.

Mọi request ở các bước trên tự huỷ sau 15 giây (`AbortSignal.timeout`), để một kết nối treo không chặn mọi lần làm mới về sau.

Web chỉ đọc JSON bằng `response.json()`, không chạy code của bên thứ ba.

### 8.3 Rút gọn

`extractGameData(objects)` (hàm thuần) trả về `{ names, thWeaponMax }`:

- `names[dataId] = name` cho mọi object có `dataId` là số nguyên và `name` là chuỗi. Áp dụng cho cả object gốc lẫn từng phần tử trong mảng `modules` và `types` của nó.
- Với object có `dataId === 1000001`: `thWeaponMax[level] = levels[i].weapon.levels.length` cho mỗi `levels[i]` có `weapon.levels` là mảng.

### 8.4 Cache và làm mới

Key `coc-timer:names` lưu `{ version, fetchedAt, attemptedAt, names, thWeaponMax }`. `version` là phiên bản gói npm của dữ liệu đang có. `fetchedAt` là lần gần nhất kiểm tra thành công, là `null` khi chưa thành công lần nào.

`shouldRefresh(cache, now, hasUnknownIds)` trả về `true` khi thỏa một trong các điều kiện:

- Chưa có cache hoặc `fetchedAt === null`, và chưa thử lần nào hoặc `now − attemptedAt ≥ 5 phút`. Ngưỡng ngắn hơn hai trường hợp dưới, vì lúc này tên đang hiện toàn `#<ID>`.
- `now − fetchedAt ≥ 24 giờ` và `now − attemptedAt ≥ 1 giờ`.
- `hasUnknownIds` là `true` và `now − attemptedAt ≥ 1 giờ`.

Cách gọi:

- `app.js` kiểm tra khi tải trang, khi trang hiện lại (`visibilitychange` sang `visible`, ví dụ mở lại app từ nền trên iPhone) và sau mỗi lần import. `hasUnknownIds` là `true` khi có ID của item hoặc trợ thủ chưa có trong `names`.
- `refreshGameData({ now, hasUnknownIds, fetchFn })` lo toàn bộ việc làm mới. Mỗi lúc chỉ chạy một lần: gọi trong lúc đang chạy thì nhận lại đúng promise đang chạy. Trước khi gọi mạng thì ghi `attemptedAt`.
- Làm mới bắt đầu bằng `fetchLatestVersion`. Nếu phiên bản trùng `version` đang có (và `fetchedAt` khác `null`) thì không tải lại file, chỉ cập nhật `fetchedAt`. Nhờ vậy, mỗi lần kiểm tra khi không có bản mới chỉ tốn 1 request.
- Thành công thì lưu `{ version, fetchedAt: now, attemptedAt: now, names, thWeaponMax }`, rồi vẽ lại. Nếu tải thiếu file (`complete` là `false`) thì vẫn dùng dữ liệu nhưng lưu `version: null`, để lần làm mới sau (theo các điều kiện ở trên) tải lại đủ thay vì dùng mãi bản thiếu. Thất bại thì giữ dữ liệu cũ và ghi `console.warn`.
- Đọc hoặc ghi localStorage lỗi thì coi như không có cache, không báo lỗi.

### 8.5 Đặt tên

- `nameOf(gameData, id)`: trả về `names[id]`, không có thì trả về `#<id>`.
- `itemTitle(gameData, item)`:
  - Module Crafting Station (`parentId !== null`): `"<nameOf(parentId)> · <nameOf(id)> <level>→<level+1>"`.
  - Town Hall có `weapon !== null`: gọi `max = thWeaponMax[level]`. Nếu `max` có giá trị và `weapon ≥ max` thì ra `"Town Hall <level>→<level+1>"`. Ngược lại ra `"Town Hall <level> · nâng TH hoặc vũ khí"`.
  - Các trường hợp còn lại: `"<nameOf(id)> <level>→<level+1>"`.

## 9. Lưu acc (`js/accounts.js`)

Key `coc-timer:accounts` lưu mảng `[{ tag, name, export, url? }]`, theo thứ tự thêm vào. `url` chỉ có ở acc mặc định (mục 9.1), là link nguồn của acc đó. Mọi key localStorage của app đều có prefix `coc-timer:`, vì các repo dưới cùng `<user>.github.io` dùng chung storage.

- `loadAccounts()`: đọc danh sách. Phần tử có `export` không qua được bước kiểm tra ở mục 5.1 thì bị lọc bỏ. Phần tử có `name` không phải chuỗi khác rỗng thì lấy `name = tag`. JSON hỏng hoặc storage bị chặn thì trả về `[]`.
- `importExport(value, { name, url } = {})` trả về `{ status, accounts }`:
  - Tag chưa có: thêm vào cuối với `name` đã làm gọn như `renameAccount` (không có thì lấy tag), kèm `url` nếu có, `status: 'added'`.
  - Tag đã có và `value.timestamp ≥ export.timestamp` đang lưu: thay `export`, giữ `name`, gắn `url` nếu có, `status: 'updated'`.
  - Tag đã có và `value.timestamp <` bản đang lưu: không đổi gì, `status: 'older'`.
  - Ghi storage lỗi: `status: 'storage-error'`, danh sách giữ như trước khi gọi.
- `renameAccount(tag, name)`: trim, cắt còn tối đa 24 ký tự. Tên rỗng thì đặt lại bằng tag. Trả về danh sách mới.
- `deleteAccount(tag, url)`: trả về danh sách mới. Có `url` (khi đồng bộ acc mặc định) thì chỉ xoá khi acc trong storage vẫn gắn đúng link đó, để tab mở từ trước không xoá nhầm acc cùng tag vừa được nhập tay lại ở tab khác.
- `renameAccount` và `deleteAccount` bỏ qua lỗi ghi storage.

Key `coc-timer:view` lưu `'timeline'` hoặc `'accounts'`. Giá trị khác hoặc không đọc được thì dùng `'timeline'`.

### 9.1 Acc mặc định (`accounts.json`, `js/remote.js`)

Người dùng lưu JSON export của mình lên jstash (link public, sửa được nội dung tại chính link đó). `accounts.json` ở gốc repo ghi danh sách acc mặc định:

```json
[
  { "name": "Main account", "url": "https://j.jstash.app/n2jMfvdaUZQWXAxx7cCi_A" },
  { "name": "Sub account", "url": "https://j.jstash.app/JxA8KV5HCTJcHbHprqCBtA" }
]
```

- `parseRemoteConfig(value)`: giữ phần tử có `name` là chuỗi khác rỗng và `url` là link `https:` hợp lệ; không phải mảng thì trả về `[]`.
- `fetchRemoteAccounts(fetchFn)`: tải `./accounts.json`, rồi tải từng link song song. Mọi request dùng `cache: 'no-cache'` (luôn hỏi lại server, jstash trả `ETag` nên không đổi thì rất nhẹ) và tự huỷ sau 15 giây. Nội dung được kiểm tra bằng `readExport`. Kết quả theo đúng thứ tự trong file: `{ name, url, value }` khi hợp lệ, hoặc `{ name, url, error }` với `error` là `'network'`, `'json'`, `'format'` hoặc `'future'`. Không đọc được `accounts.json` thì trả về `[]`.
- `planSync(accounts, results)`: hàm thuần, so kết quả tải với danh sách acc đang hiện. Mỗi link gắn với tối đa một acc. Trả về `{ remove, save, failed }`:
  - `failed`: link lỗi kèm lỗi của nó. Nhiều link trả về cùng một tag thì không link nào trong số đó được dùng, mỗi link báo lỗi `'duplicate'`.
  - `remove`: `{ tag, url }` của acc đang gắn với một link hợp lệ mà không link hợp lệ nào còn trả về tag đó, tức link đã đổi sang acc khác. Nhờ vậy sửa nội dung link nhiều lần không cộng dồn acc. Acc nhập tay và acc của link lỗi được giữ. Hai link đổi acc cho nhau thì không acc nào bị xoá, mỗi acc được gắn sang link mới (trừ khi bản tải về cũ hơn bản đang lưu).
  - `save`: các bản hợp lệ `{ value, name, url }`, trừ bản trùng tag, `url` và `timestamp` với acc đang hiện.
- `app.js` gọi đồng bộ khi tải trang và khi trang hiện lại, tối đa mỗi phút một lần, mỗi lúc một lần. Khi đang tải mà chưa có acc nào (lần đầu mở trên máy mới), app ẩn khung "Chưa có acc nào" và ghi "Đang tải acc mặc định…" ở chân trang. Có kết quả thì gọi `deleteAccount(tag, url)` cho từng mục trong `remove`, rồi `importExport(value, { name, url })` cho từng mục trong `save`; mục nào gặp `storage-error` thì được thêm vào danh sách lỗi. So với danh sách đang hiện (không phải danh sách trong storage) để khi tab khác đã ghi bản mới vào storage, tab này vẫn đọc lại và vẽ lại. Vì vậy bản mới hơn thay bản cũ và được gắn link, tên người dùng đã đổi được giữ, còn bản cũ hơn bản đang lưu (ví dụ vừa dán tay bản mới hơn) thì bị bỏ qua.
- `name` trong `accounts.json` chỉ dùng khi acc được thêm (lần đầu, hoặc thêm lại sau khi bị xoá hay sau khi link đổi acc; khi đó tên tự đặt trước đây không còn); acc đã lưu giữ tên đang có. Bỏ một acc khỏi `accounts.json` thì máy đã có acc đó vẫn giữ nó, không còn được cập nhật, cho tới khi bấm Xoá.
- Có thay đổi thì đọc lại danh sách acc, dựng lại snapshot, vẽ lại và kiểm tra làm mới bảng tên.
- Acc mặc định được lưu như acc thường nên xem được khi offline. `accounts.json` nằm trong `ASSETS` của service worker.

## 10. Định dạng (`js/format.js`)

Mọi hàm dùng múi giờ của máy.

- `formatDuration(ms)`: lấy `s = Math.ceil(ms / 1000)` (âm thì coi là 0), rồi hiện 2 đơn vị lớn nhất: `1d 9h`, `4h 21m`, `12m 5s`. Luôn hiện đủ 2 đơn vị, kể cả khi đơn vị sau bằng 0 (`1d 0h`, `4h 0m`). Dưới 1 phút thì chỉ hiện giây: `45s`, `0s`.
- `formatClock(ms)`: `HH:MM` dạng 24 giờ, ví dụ `20:20`.
- `formatDateTime(ms, now)`: cùng ngày với `now` thì là `HH:MM`, khác ngày thì là `HH:MM dd/MM`.
- `dayKey(ms)`: `YYYY-MM-DD`.
- `dayLabel(ms, now)`: `Hôm nay`, `Ngày mai`, hoặc `<Thứ> dd/MM`. Tên thứ gồm Chủ Nhật, Thứ Hai, Thứ Ba, Thứ Tư, Thứ Năm, Thứ Sáu, Thứ Bảy.
- `formatAge(ms)`: dưới 1 phút là `vừa xong`, sau đó là `N phút trước`, `N giờ trước`, `N ngày trước` (làm tròn xuống).

## 11. Giao diện (`index.html`, `style.css`, `js/app.js`)

### 11.1 Chung

- Chữ trên giao diện là tiếng Việt. Tên mục giữ tiếng Anh như trong bộ dữ liệu. Tên app là "CoC Timer".
- Nền tối `#0f172a`, ưu tiên điện thoại.
  - Padding tôn trọng `env(safe-area-inset-*)` (dùng kèm `viewport-fit=cover`).
  - Giờ và đếm ngược dùng `font-variant-numeric: tabular-nums`.
  - Nút bấm có chữ; nút chỉ có icon thì có `aria-label` tiếng Việt.
  - Nút bấm cao tối thiểu 44px (vùng chạm trên điện thoại). Ô nhập chữ (ô dán JSON, ô đổi tên) dùng cỡ 16px, vì nhỏ hơn thì Safari iOS tự phóng to trang khi chạm vào.
  - Khi trình duyệt tắt JavaScript, trang hiện dòng "Cần bật JavaScript để dùng CoC Timer."
- Thanh trên gồm tên app, nút `＋ Nhập JSON` và nút chuyển chế độ (`Dòng thời gian` | `Theo acc`, có `aria-pressed`).
- Chưa có acc nào: hiện hướng dẫn lấy JSON trong game (Settings → More Settings → Data Export → Copy), kèm nút Nhập JSON.
- Giờ ước tính hiện kèm `~` phía trước. Item có `helperId` thì có thêm ⚡ sau tên.
- Item không chiếm thợ làng chính thì có nhãn nhỏ: `Lab`, `Pet`, `Làng thợ xây` (mọi mục của làng thợ xây, kể cả nghiên cứu ở Star Lab), `Khác`. Trên thẻ acc, nhãn trùng tiêu đề nhóm chứa mục thì bỏ.
- Giao diện gọi Builder Base là "Làng thợ xây" (cặp với "Làng chính"). Chỗ nào nhắc tới thợ, Lab, Star Lab hay Clock Tower thì cũng cho biết làng: bằng dòng "<tên làng>: …", tiêu đề nhóm hoặc nhãn.
- **Tô dòng sắp xong:** dòng có đếm ngược được tô theo `urgency(at − now)` (mục 7), để thấy ngay mục nào sắp xong mà chuẩn bị.
  - `near` (còn trên 2 giờ tới 8 giờ, mức "chuẩn bị"): vạch vàng (`--warn`) bên trái, nền vàng nhạt (độ đục khoảng 10%), số đếm ngược màu vàng.
  - `soon` (còn ≤ 2 giờ, mức "sắp xong"): vạch đỏ (`--danger`), nền đỏ đậm hơn nền vàng (khoảng 18%), số đếm ngược màu đỏ và in đậm. Nền đậm hơn để hai mức vẫn phân biệt được khi nhiều dòng cùng được tô.
  - Áp dụng cho mọi dòng sự kiện ở Dòng thời gian (mục nâng cấp, trợ thủ có lượt mới, Clock Tower) và các mục chưa xong trên thẻ acc. Mục có giờ ước tính (`~`) xét theo giờ ước tính.
  - Vạch và nền tràn ra lề hai bên 8px, nên chữ trong dòng được tô vẫn thẳng hàng với dòng thường.
  - Giao diện không có chú thích màu; README ghi ý nghĩa.
- Không dùng `prompt()`, `confirm()` hay `alert()`.

### 11.2 Nhập JSON

- Dùng phần tử `<dialog>` gồm ô dán (textarea), nút "Dán từ clipboard", nút "Lưu" và nút "Huỷ".
- Nút "Dán từ clipboard" chỉ hiện khi có `navigator.clipboard.readText`. Nếu đọc lỗi (ví dụ bị từ chối quyền) thì hiện "Không đọc được clipboard, hãy dán thủ công."
- Khi mở hộp thoại: trên màn cảm ứng (`pointer: coarse`), focus vào nút "Dán từ clipboard" để bàn phím không bật lên che các nút. Trên máy tính thì focus vào ô dán.
- Bấm Lưu: `readExport` → `importExport` → đóng hộp thoại và vẽ lại → kiểm tra làm mới bảng tên (mục 8.4).
- Lỗi hiện ngay trong hộp thoại (vùng `aria-live`), hộp thoại vẫn mở. Với lỗi nằm ở nội dung đã dán (`json`, `format`, `future`, `older`), ô dán có thêm `aria-invalid="true"`, và thuộc tính này được gỡ khi người dùng sửa nội dung:
  - `json`: "Không đọc được JSON. Hãy dán đúng nội dung đã copy từ game."
  - `format`: "Đây không phải dữ liệu export của Clash of Clans (thiếu tag hoặc timestamp)."
  - `future`: "Thời gian export ở tương lai so với giờ trên máy. Kiểm tra lại giờ máy hoặc nội dung đã dán."
  - `older`: "Bản này cũ hơn bản đang lưu của <tên acc> (bản đang lưu export lúc <formatDateTime(timestamp của bản đang lưu × 1000, now)>). Giữ nguyên bản đang lưu."
  - `storage-error`: "Không lưu được: trình duyệt chặn hoặc hết chỗ lưu."

### 11.3 Dòng thời gian (mặc định)

- **Cần làm ngay:** mỗi acc có ít nhất một mục `attention` thì có một khối: tên acc, rồi mỗi làng có việc một dòng "Làng chính: …", "Làng thợ xây: …" hoặc "Khác: …" (theo thứ tự đó). Các mục trong dòng nối bằng ` · ` và giữ thứ tự của `attention`.
  - Mục `done` thuộc làng theo `base` của mục. Thợ làng chính, Lab, Pet House và trợ thủ thuộc làng chính. Thợ làng thợ xây, Star Lab và Clock Tower thuộc làng thợ xây.
  - `done`: "<itemTitle> đã xong".
  - `free`: "N thợ rảnh" (dòng chứa nó cho biết thợ của làng nào).
  - `idle`: "Lab trống", "Pet House trống", "Star Lab trống".
  - `helper-unassigned`: "<tên trợ thủ> chưa giao việc".
  - `helper-turn`: "<các tên trợ thủ> có lượt mới".
  - `clocktower`: "Clock Tower sẵn sàng".
  - Không acc nào có việc thì ẩn cả khối.
- **Sự kiện:** gộp `upcoming` của mọi acc, xếp theo `at`, chia nhóm theo `dayLabel`. Mỗi dòng gồm:
  - Giờ (`formatClock`, có `~` nếu là ước tính).
  - Nội dung: `itemTitle` kèm nhãn ở mục 11.1, hoặc "Trợ thủ có lượt mới (<tên>)", hoặc "Clock Tower sẵn sàng" kèm nhãn `Làng thợ xây`.
  - Tên acc và thời gian còn lại (`formatDuration`).
  - Dòng được tô theo mốc sắp xong (mục 11.1).
- Không còn sự kiện nào thì hiện dòng "Không còn mục nào đang chạy. Bắt đầu nâng cấp mới trong game rồi nhập lại JSON."

### 11.4 Theo acc

Mỗi acc là một thẻ. Trên màn rộng (≥ 768px), các thẻ xếp theo lưới `repeat(auto-fit, minmax(360px, 1fr))`. Cột trống được gộp lại, nên khi chỉ có 2 acc thì hai thẻ chia đều chiều ngang, không chừa một cột trống bên phải.

- **Đầu thẻ:**
  - Tên acc (kèm tag nếu tên khác tag), `TH<townHall>`, `BH<builderHall>` (nếu có), chữ `jstash` với acc mặc định, và "cập nhật <formatAge>". Phần "cập nhật" đổi sang màu vàng khi bản export đã cũ hơn 24 giờ.
  - Nút ⋯ mở 3 nút:
    - Đổi tên: ô nhập ngay trên thẻ, tối đa 24 ký tự. Enter để lưu, Esc để huỷ. Ô nhập nhận focus ngay trong lúc xử lý cú chạm (để iPhone bật bàn phím). Nếu thẻ bị vẽ lại giữa chừng thì chữ đang gõ được giữ lại, và ô nhập mới chỉ nhận lại focus khi ô cũ đang có focus. Lưu xong thì dựng lại snapshot từ danh sách đọc lại từ storage (có thể có acc do tab khác vừa nhập).
    - Xoá (có ở mọi acc; acc mặc định bị xoá sẽ được tải lại ở lần đồng bộ sau, nên nút này cũng là cách làm mới khi dữ liệu lưu bị hỏng; acc đã bỏ khỏi `accounts.json` thì xoá hẳn): bấm một lần thì nút đổi thành "Bấm lần nữa để xoá" trong 3 giây. Lần bấm xác nhận đến sớm hơn 0,5 giây bị bỏ qua, để một cú chạm đúp không xoá nhầm. Bấm ⋯ hoặc Đổi tên thì huỷ trạng thái chờ xoá.
    - Khi menu mở đủ 3 nút mà không đủ chỗ, menu xuống hàng dưới thay vì bóp tên acc.
    - Đóng: đóng menu.
- **Dòng chỗ trống** từ `slotStatus`, mỗi làng một dòng: "Làng chính: Thợ <free>/<total> rảnh · Lab bận|trống · Pet bận|trống" và "Làng thợ xây: Thợ <free>/<total> rảnh · Star Lab bận|trống". Phần nào là `null` thì bỏ; làng thợ xây không còn phần nào thì bỏ cả dòng. Chỗ đang trống được tô nổi bật.
- **Danh sách mục** chia theo `base`: LÀNG CHÍNH, LÀNG THỢ XÂY, KHÁC (nhóm rỗng thì ẩn).
  - Mục đã xong đứng đầu, có dấu ✓ và chữ "đã xong".
  - Mục chưa xong xếp theo `endAt`, mỗi dòng hiện `formatDuration` và `formatDateTime`, và được tô theo mốc sắp xong (mục 11.1).
- **TRỢ THỦ** (khi `helpers` không rỗng):
  - Nếu mọi trợ thủ có cùng `readyAt` khác `null` thì ghi một lần ở tiêu đề: "lượt mới <formatDateTime>" (chỉ khi mốc đó còn ở tương lai). Ngược lại, mỗi dòng có `readyAt` ở tương lai tự ghi " · lượt mới <formatDateTime>".
  - Builder's Apprentice và Lab Assistant: "<tên> lv<level> → <itemTitle của mục được gán>" khi mục đó chưa xong. Nếu chưa được gán hoặc mục được gán đã xong thì ghi "<tên> lv<level> · chưa giao việc" (tô nổi bật).
  - Trợ thủ khác: "<tên> lv<level>". Khi `readyAt` là `null` hoặc đã qua thì thêm "có lượt mới" (tô nổi bật).
- **Clock Tower** (khi `clockTowerReadyAt !== null`): "Clock Tower sẵn sàng lúc <formatDateTime>", hoặc "Clock Tower sẵn sàng" khi mốc đã qua. Dòng này có nhãn `Làng thợ xây`.

### 11.5 Đồng hồ

- Khi tải trang: đọc danh sách acc và cache tên, vẽ toàn bộ, kiểm tra làm mới bảng tên, rồi chạy `setInterval(tick, 1000)`.
- Mỗi lần vẽ toàn bộ, app ghi lại ngày hiện tại và mốc tương lai gần nhất của mọi acc, xét các mốc sau: sự kiện trong `upcoming`, `readyAt` của mọi trợ thủ, và lúc bản export cũ quá 24 giờ.
- `tick()` chỉ cập nhật chữ đếm ngược (các phần tử có `data-at`) cùng class mốc sắp xong của dòng chứa nó, và chữ "cập nhật … trước". Dòng qua mốc 8 giờ hay 2 giờ đổi màu ngay ở lần `tick()` đó, không cần vẽ lại. Khi đã qua mốc đã ghi, hoặc đã sang ngày khác, thì vẽ lại toàn bộ. Nhờ vậy ô đổi tên đang nhập không bị mất focus mỗi giây.
- Khi `visibilitychange` chuyển sang `visible` thì gọi `tick()` ngay và kiểm tra làm mới bảng tên (mục 8.4).
- Service worker được đăng ký khi tải trang nếu có `navigator.serviceWorker`. Lỗi thì ghi `console.warn`.
- Đồng bộ acc mặc định (mục 9.1) chạy khi tải trang và khi `visibilitychange` chuyển sang `visible`.

### 11.6 Chân trang

- Trạng thái đồng bộ acc mặc định: "Đã kiểm tra dữ liệu mới của acc mặc định lúc HH:MM.", hoặc khi có lỗi "Chưa cập nhật được acc mặc định: <tên acc> (<lý do>), …". Lý do theo lỗi: `network` → "không tải được"; `json`, `format` → "nội dung link không phải dữ liệu export"; `future` → "thời gian export ở tương lai"; `duplicate` → "trùng acc với link khác"; `storage-error` → "không lưu được vào trình duyệt". Đang tải lần đầu khi chưa có acc nào thì ghi "Đang tải acc mặc định…". Chưa đồng bộ xong lần nào, hoặc không đọc được `accounts.json`, thì để trống.
- Nguồn tên mục: "Tên mục: clash-of-clans-data (MIT)", kèm thời điểm `fetchedAt`. Chưa có dữ liệu thì ghi "Đang tải tên mục…" trong lúc đang tải, và "Chưa tải được tên mục, sẽ thử lại." khi tải lỗi.
- Dòng miễn trừ của Supercell, giữ nguyên tiếng Anh: "This material is unofficial and is not endorsed by Supercell. For more information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy."

### 11.7 Bảo mật

- Mọi chuỗi lấy từ JSON hoặc bộ dữ liệu chỉ được đưa vào trang bằng `textContent`, không dùng `innerHTML`.
- `index.html` có CSP:
  `default-src 'self'; connect-src 'self' https://data.jsdelivr.com https://cdn.jsdelivr.net https://j.jstash.app; img-src 'self' data:; style-src 'self'; script-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'self'`.

## 12. PWA

- `manifest.webmanifest`:
  - `name` và `short_name` là "CoC Timer", `lang` là `vi`.
  - `id`, `start_url`, `scope` đều là `./`; `display` là `standalone`.
  - `background_color` và `theme_color` là `#0f172a`.
  - Icon 192 và 512 dùng `purpose: any`; icon 512 được khai báo thêm một lần với `purpose: maskable`.
- Icon tự vẽ (đồng hồ cát, không dùng hình của game), thiết kế full-bleed, nội dung nằm trong vùng an toàn 80%. File PNG xuất từ `icons/icon.svg` bằng Chrome headless, commit cả PNG.
- `sw.js` giống `app-the-duc`:
  - Cache `coc-timer-v1`. `install` cache các file của app (`./`, CSS, JS, `accounts.json`, manifest, icon, không có `./index.html`) rồi `skipWaiting()`.
  - `activate` xoá các cache có prefix `coc-timer-` khác bản hiện tại, rồi `clients.claim()`.
  - `fetch`: chỉ xử lý request GET cùng origin, theo kiểu network-first với `cache: 'no-cache'`. Tải được thì trả response ngay và ghi vào cache ở nền (`event.waitUntil`); lỗi ghi cache (hết chỗ, chế độ riêng tư) bị bỏ qua, không làm hỏng response. Lỗi mạng thì trả bản trong cache (`ignoreSearch: true`, `ignoreVary: true`); request điều hướng không có trong cache thì trả `./`.
  - Request tới jsDelivr là khác origin nên không đi qua cache của service worker; bảng tên đã được cache trong localStorage (mục 8.4).
  - Khi thêm hoặc bớt file của app: sửa danh sách `ASSETS` và tăng version cache. Test `tests/sw-assets.test.js` báo lỗi khi `ASSETS` có file không tồn tại (sẽ làm bước install thất bại) hoặc thiếu một file `js/*.js`.

## 13. Xử lý lỗi

- JSON sai: báo lỗi trong hộp thoại (mục 11.2), không lưu gì.
- localStorage hỏng hoặc bị chặn:
  - Danh sách acc và bảng tên được coi là rỗng.
  - Lỗi ghi khi nhập JSON thì báo `storage-error` trong hộp thoại; khi đồng bộ acc mặc định thì báo ở chân trang (mục 11.6). Lỗi ghi ở các thao tác khác thì bỏ qua.
- Không tải được bảng tên: dùng cache cũ. Chưa có cache thì tên hiện `#<ID>`, thời gian vẫn tính đúng.
- Phần tử lạ trong JSON (thiếu `data`, `timer` không phải số hoặc quá 1 năm, …): bỏ qua phần tử đó.
- Không có Clipboard API hoặc service worker: chỉ thiếu đúng tính năng đó.

## 14. Giới hạn đã biết

- **Potion:** JSON không có thông tin potion, nên nếu lúc export đang dùng Builder Potion hoặc Research Potion thì thực tế xong sớm hơn app tính. Nên export lại sau khi hết potion. Nếu sau này `boosts` có key mới thì bổ sung.
- **Xong sớm bằng gem hoặc sách:** app không biết cho tới khi import lại.
- **Vũ khí Town Hall:** khi vũ khí chưa max, app không biết đang nâng TH hay nâng vũ khí, nên ghi "nâng TH hoặc vũ khí". Giờ xong vẫn đúng.
- **Gear Up:** chưa có JSON mẫu (mỗi nguồn dùng key khác nhau: `geared_up` hoặc `gear_up`), nên Gear Up hiện như nâng cấp thường và bị tính vào thợ làng chính.
- **Trợ thủ:** chu kỳ 23 giờ lấy từ nguồn bên thứ ba. Nếu các trợ thủ dùng chung đồng hồ, trợ thủ chưa dùng trong ngày vẫn có thể bị ghi thời gian chờ, vì vậy app ghi "lượt mới" thay cho "sẵn sàng". Bộ dữ liệu ghi Prospector là `93000002` nhưng thiếu ID của Alchemist, nên tên hai trợ thủ này có thể bị đổi chỗ cho nhau.
- **Đếm thợ:** luật đếm thợ B.O.B và thợ Builder Base lấy theo Clash Max, chưa đối chiếu được trong game. Thợ Goblin trong sự kiện không có trong JSON.
- **Dữ liệu theo máy:** mỗi trình duyệt trên mỗi máy lưu riêng. Trên iPhone, Safari và app đã thêm vào màn hình chính cũng lưu riêng. Xoá dữ liệu trình duyệt thì mất.
- **Dữ liệu acc hỏng:** acc có bản export không còn hợp lệ (dữ liệu hỏng, hoặc sau này siết điều kiện của `isExport`) bị bỏ qua khi đọc, và mất hẳn ở lần ghi kế tiếp (nhập, đổi tên, xoá). App không giữ bản sao lưu; nhập lại JSON từ game là khôi phục được.
- **Đồng hồ máy:** đếm ngược dựa trên giờ của thiết bị. Giờ máy sai thì kết quả sai theo.
- **Trình duyệt:** các request dùng `AbortSignal.timeout` (có từ Safari/iOS 16, Chrome 103, Firefox 100). Trình duyệt cũ hơn không tải được acc mặc định và tên mục.
- **Acc mặc định:** dữ liệu lấy từ jstash, nên phụ thuộc vào việc jstash còn hoạt động và cho sửa nội dung tại link cũ. Repo để public nên ai xem repo cũng thấy hai link và dữ liệu acc. Đổi link hay thêm acc mặc định thì phải sửa `accounts.json` và commit. Nếu jstash cho người khác sửa nội dung chỉ cần biết link, thì ai xem repo cũng có thể đổi dữ liệu hai acc này. Nếu biết tag của một acc khác trên máy (kể cả acc nhập tay), người đó còn có thể ghi đè acc đó qua link, rồi làm nó bị xoá khi link đổi sang tag khác; nhập lại từ game là có lại. Dữ liệu sửa bậy không vào được HTML, export có thời gian ở tương lai quá 24 giờ bị từ chối, và mỗi link chỉ giữ một acc (mục 9.1) nên không cộng dồn acc trong storage. Nhưng nó vẫn có thể làm hiện sai số liệu, làm app chậm đi (trong giới hạn 256 KB), hoặc có timestamp hơi muộn hơn giờ máy (ở tương lai nhưng chưa quá 24 giờ) khiến bản thật bị coi là cũ hơn. Khi đó sửa lại nội dung trên jstash rồi bấm Xoá acc để tải lại bản đúng.
- **Bộ dữ liệu bên ngoài:** nếu gói clash-of-clans-data đổi cấu trúc thì tên mục có thể hiện `#<ID>`, cho tới khi sửa `names.js`. Gói npm chỉ có đồ mới khi tác giả phát hành bản mới (bản 0.19.1 ra ngày 29/10/2026, trong khi repo GitHub cập nhật liên tục), nên tên của đồ vừa ra trong game có thể hiện `#<ID>` một thời gian.

## 15. Kiểm thử

**Unit test:** chạy `npm test` (tức `node --test`), không cần cài thêm gì. Test liên quan tới giờ đặt `process.env.TZ = 'Asia/Ho_Chi_Minh'` ở đầu file. Ngoài các module dưới đây còn có `tests/sw-assets.test.js` kiểm tra danh sách `ASSETS` của `sw.js` (mục 12).

Fixture `tests/fixtures/export.json` là JSON export mẫu, với tag thật đã thay bằng `#TEST0001`. `timestamp = 1796556491` tương ứng 18:28:11 Chủ Nhật 06/12/2026 (UTC+7).

- `parse.js`:
  - `readExport`: chuỗi không phải JSON, JSON không phải object, thiếu tag, tag sai dạng, timestamp không phải số nguyên dương, timestamp vượt giới hạn của `Date`, chuỗi có khoảng trắng hai đầu, thời gian ở tương lai quá 24 giờ (`future`, kể cả trường hợp nhầm ms thành giây), chuỗi quá 256 KB.
  - Fixture ra đúng 10 item:

    | section | id | level | Giờ xong (ms) | Ước tính |
    |---|---|---|---|---|
    | buildings | 1000009 | 13 | 1796557676000 | không |
    | buildings | 1000008 | 19 | 1796613583000 | không |
    | buildings | 1000070 | 9 | 1796810582000 | có (thô: 1796832182000) |
    | units | 4000023 | 7 | 1796678748000 | có (thô: 1796682348000) |
    | heroes | 28000000 | 42 | 1796570993000 | không |
    | heroes | 28000004 | 34 | 1796642991000 | không |
    | pets | 73000011 | 4 | 1796563241000 | không |
    | buildings2 | 1000034 | 8 | 1796944795000 | không |
    | buildings2 | 1000045 | 5 | 1796620613000 | không |
    | units2 | 4000041 | 13 | 1796573487000 | không |

  - Thông tin acc của fixture: `townHall` 17, `townHallWeapon` 1, `builderHall` 8. `capacity` là `{ builders: 5, bbBuilders: 2, hasPetHouse: true, hasStarLab: true }`.
  - Trợ thủ: 4 trợ thủ đều có `readyAt` 1796606843000. 93000000 có level 2 và được gán vào item Blacksmith; 93000001 có level 1 và được gán vào item Baby Dragon (`units`). `clockTowerReadyAt` là 1796627796000.
  - Dữ liệu tự tạo:
    - Module Crafting Station có `timer`.
    - Key lạ có phần tử mang `timer` thì ra `base: 'other'`.
    - Thợ B.O.B: có 1000064 ở `buildings`; có 1000065 ở `buildings2` với `lvl` 4 so với 5.
    - Thợ BB khi không có O.T.T.O: `builderHall` 5 cho ra 1, `builderHall` 6 cho ra 2.
    - Không có Builder Hall thì `bbBuilders = 0`.
    - `helper_recurrent` nhưng thiếu trợ thủ tương ứng thì không ước tính.
    - Phần tử sai kiểu thì bị bỏ qua.
    - Key trùng tên thuộc tính của `Object.prototype` (`constructor`, `toString`, `__proto__`) vẫn vào nhóm `other`.
    - Timer quá 1 năm bị bỏ qua, kể cả khi có trợ thủ (không bị treo).
    - Gọi thẳng `buildSnapshot` với timestamp khổng lồ (ví dụ 5.07e39) và có trợ thủ: trả về ngay, mục không được ước tính.
    - `helper_cooldown` hoặc `clocktower_cooldown` quá 1 năm thì mốc tương ứng là `null`; Clock Tower bằng 0 vẫn hợp lệ.
- `estimate.js`: các ca ở bảng mục 6.
- `status.js` (dùng snapshot của fixture):
  - Tại `now = exportedAt`: thợ 5/5 bận, thợ BB 2/2 bận, Lab, Pet và Star Lab đều bận, `attention` rỗng.
  - Tại `now` = 1796557677000 (sau khi Archer Tower xong): có `done` (Archer Tower) và `free` builder 1.
  - Tại `now` = 1796606843000: có `helper-turn` cho [93000002, 93000003].
  - Tại `now` = 1796627796000: có `clocktower`.
  - Tại `now` = 1796810582000 (Blacksmith xong): có `helper-unassigned` cho cả 93000000 lẫn 93000001, vì mục được gán của cả hai đều đã xong.
  - `upcoming` tại `exportedAt` có 12 sự kiện: 10 item, 1 `helper-turn` lúc 1796606843000 và 1 `clocktower`. Thứ tự đúng theo `at`.
  - Dữ liệu tự tạo: Lab Assistant không có `helper_recurrent` ở mục nào thì có `helper-unassigned`.
  - `urgency`: `NEAR_MS + 1` → `null`; đúng `NEAR_MS` → `'near'`; `SOON_MS + 1` → `'near'`; đúng `SOON_MS` → `'soon'`; 0 và số âm → `'soon'`.
- `names.js`:
  - `extractGameData` với object có `modules`, có `types`, và Town Hall có `weapon.levels`.
  - `fetchLatestVersion` với `fetch` giả: đọc đúng `version`, gọi với `cache: 'no-cache'` và có `signal` huỷ khi quá lâu, báo lỗi khi thiếu `version` hoặc `version` có ký tự làm đổi đường dẫn URL.
  - `fetchGameData` với `fetch` giả: lọc đúng đường dẫn, gọi đúng URL có số phiên bản; báo thất bại khi tải danh sách file lỗi, khi danh sách rỗng hoặc khi hơn 10% file lỗi; bỏ qua lỗi lẻ tẻ.
  - `refreshGameData`: lần đầu tải đủ; phiên bản không đổi thì chỉ gọi 1 request; có phiên bản mới thì tải lại; tải thiếu file thì lưu `version: null` và lần sau tải lại; không cần kiểm tra thì không gọi mạng; lỗi thì giữ dữ liệu cũ; gọi chồng thì dùng chung một promise.
  - `shouldRefresh`: cả 3 điều kiện, các trường hợp đang bị giới hạn (5 phút khi chưa có dữ liệu, 1 giờ cho hai trường hợp còn lại).
  - `nameOf` với ID có và chưa có trong bảng.
  - `itemTitle`: mục thường, module Crafting Station, Town Hall với vũ khí chưa max, đã max, và khi `thWeaponMax` chưa có.
- `remote.js` (dùng `fetch` giả): `parseRemoteConfig` giữ và bỏ đúng phần tử; `fetchRemoteAccounts` trả kết quả đúng thứ tự gồm hợp lệ, lỗi `json`, `format`, `network`, `future`; mọi request có `cache: 'no-cache'` và `signal`; không đọc được `accounts.json` thì trả về `[]`. `planSync`: máy mới, bỏ qua bản không đổi, link đổi sang acc khác, hai link trùng acc, hai link đổi acc cho nhau, link lỗi giữ acc cũ, acc nhập tay hoặc acc có link cũ được gắn sang link mới.
- `accounts.js` (dùng localStorage giả):
  - Đọc khi chưa có dữ liệu, JSON hỏng, phần tử hỏng.
  - Ra đủ các status `added`, `updated`, `older`, `storage-error`.
  - `updated` giữ nguyên `name`.
  - Đổi tên: trim, cắt 24 ký tự, tên rỗng thì về tag.
  - Xoá; xoá kèm `url` chỉ xoá acc còn gắn đúng link đó.
  - `importExport` với `{ name, url }`: acc mới lấy tên đã làm gọn và lưu `url`; acc đã có giữ tên người dùng đặt và gắn `url`; đổi tên vẫn giữ `url`.
- `format.js`:
  - `formatDuration`: 0, 45 giây, 12m 5s, 4h 21m, 1d 9h, số âm.
  - `formatClock` và `formatDateTime`: cùng ngày, khác ngày.
  - `dayLabel`: hôm nay, ngày mai, Thứ Ba 08/12.
  - `formatAge`: các ngưỡng phút, giờ, ngày.

**Kiểm tra trên trình duyệt** (chạy `npm start`, mở qua `localhost`):

- Tải trang không có lỗi console. Bảng tên tải được và chân trang hiện thời điểm tải.
- Dán fixture, rồi so với bảng ở trên: tên, level, giờ xong, dấu `~` và ⚡ phải đúng.
- Chuyển qua lại hai chế độ xem. Tải lại trang thì vẫn giữ chế độ xem và dữ liệu.
- Đổi tên và xoá acc hoạt động. Dán lại bản cũ hơn thì báo lỗi `older`.
- Xem được ở khổ điện thoại (khoảng 390px) và màn rộng.
- Dòng còn ≤ 8 giờ có vạch và nền vàng, dòng còn ≤ 2 giờ có vạch và nền đỏ, ở cả hai chế độ xem. Tua đồng hồ của trang qua mốc thì dòng đổi màu mà không cần tải lại. Chữ trong dòng được tô thẳng hàng với dòng thường.
- Service worker đăng ký thành công. Ngắt mạng rồi tải lại thì vẫn xem được.

## 16. Deploy (README)

- GitHub Pages: repo public, Settings → Pages → Deploy from a branch, chọn `main` / `/ (root)`. Địa chỉ app là `https://<user>.github.io/<repo>/`.
- Tên miền riêng: app chạy tại `https://coc.huutri.xyz/`. Bản ghi CNAME `coc` → `trjvjp97.github.io` (Cloudflare, DNS only), file `CNAME` trong repo do GitHub tạo, bật Enforce HTTPS. Link github.io tự chuyển sang tên miền này. App chạy được ở cả đường dẫn gốc lẫn đường dẫn con vì mọi đường dẫn đều tương đối.
- README tiếng Việt gồm: tính năng, cách lấy JSON trong game, chạy trên máy (`npm start`, `npm test`), deploy (kể cả tên miền riêng), cài lên điện thoại, và các giới hạn ở mục 14.
- Tên menu của GitHub phải kiểm tra lại cho đúng tại thời điểm viết README.
