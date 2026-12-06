# CoC Timer

Web theo dõi thời gian nâng cấp Clash of Clans cho nhiều acc. Bạn dán JSON xuất từ game, web cho biết còn bao lâu thì xong từng công trình, nghiên cứu, linh thú…, thợ hay Lab nào đang trống, cùng trạng thái trợ thủ và Clock Tower. Dữ liệu chỉ lưu trong trình duyệt của bạn.

## Tính năng

- Nhập JSON cho nhiều acc. Nhập lại cùng acc thì thay bằng bản mới hơn.
- **Dòng thời gian:** mục của mọi acc xếp theo giờ xong. Khối "Cần làm ngay" gom mục đã xong, thợ rảnh, Lab/Pet House/Star Lab trống, trợ thủ chưa giao việc và Clock Tower sẵn sàng.
- **Theo acc:** mỗi acc một thẻ gồm chỗ trống, các mục đang chạy, trợ thủ và Clock Tower. Đổi tên và xoá acc ngay trên thẻ.
- Mục được gán Builder's Apprentice hoặc Lab Assistant lặp lại (⚡) được ước tính giờ xong (dấu `~`).
- Tên mục lấy từ bộ dữ liệu [clash-of-clans-data](https://github.com/chiefpansancolt/clash-of-clans-data) (MIT) và tự cập nhật, không cần sửa code.
- Cài như app (PWA), xem được khi không có mạng.

## Lấy JSON trong game

Trong Clash of Clans, vào **Settings → More Settings → Data Export** rồi bấm **Copy**. Mở web, bấm **＋ Nhập JSON**, dán vào rồi bấm **Lưu**.

## Chạy trên máy

Cần [Node.js](https://nodejs.org) 20 trở lên.

```bash
npm start   # static server tại http://localhost:8080
npm test    # chạy unit test
```

Không mở trực tiếp `index.html` bằng double-click: trình duyệt chặn ES module khi mở qua `file://`.

## Cấu trúc

| File | Vai trò |
|---|---|
| `index.html`, `style.css` | Giao diện |
| `js/parse.js` | Đọc JSON export thành snapshot |
| `js/estimate.js` | Ước tính giờ xong khi có trợ thủ |
| `js/status.js` | Chỗ trống, việc cần làm, sự kiện sắp tới |
| `js/names.js` | Tải và cache bảng ID → tên |
| `js/accounts.js` | Lưu danh sách acc trong localStorage |
| `js/format.js` | Định dạng thời gian |
| `js/app.js` | Nối giao diện với logic |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA: cài lên màn hình chính, chạy offline |
| `tests/` | Unit test (`node --test`) |

Thiết kế chi tiết nằm ở `docs/superpowers/specs/2026-12-06-coc-timer-design.md`.

## Deploy lên GitHub Pages

Miễn phí với repo **public**. Mỗi lần push code, trang tự cập nhật.

1. Tạo repo mới tại https://github.com/new, ví dụ đặt tên `coc-timer`. Chọn **Public** và không tick "Add a README file".
2. Đẩy code lên (thay `<username>` bằng tên tài khoản GitHub của bạn):

   ```bash
   git remote add origin https://github.com/<username>/coc-timer.git
   git push -u origin main
   ```

3. Trên GitHub, mở repo → **Settings** → **Pages**. Ở mục **Build and deployment**, chọn **Source: Deploy from a branch**, branch **`main`**, thư mục **`/ (root)`**, rồi bấm **Save**.
4. Chờ 1–2 phút. Web chạy tại `https://<username>.github.io/coc-timer/`; link này cũng hiện ở đầu trang **Settings → Pages**.

Cập nhật web: sửa code → `git commit` → `git push`, rồi chờ 1–2 phút.

## Cài lên điện thoại

Mở link web (HTTPS) trên điện thoại:

- **iPhone (Safari):** bấm **Chia sẻ** → **Thêm vào MH chính**.
- **Android (Chrome):** bấm menu **⋮** → **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**).

## Lưu ý và giới hạn

- Mỗi trình duyệt trên mỗi máy lưu dữ liệu riêng: muốn xem trên máy khác thì nhập JSON trên máy đó. Trên iPhone, Safari và app đã thêm vào màn hình chính cũng lưu riêng. Xoá dữ liệu trình duyệt thì mất.
- JSON là ảnh chụp tại lúc export. Dùng gem, sách hay potion để xong sớm thì phải nhập lại JSON.
- Giờ có dấu `~` là ước tính khi có trợ thủ, dựa trên chu kỳ 23 giờ lấy từ nguồn bên thứ ba.
- Town Hall đang nâng cấp khi vũ khí chưa max sẽ ghi "nâng TH hoặc vũ khí", vì JSON không phân biệt hai trường hợp này.
- Gear Up hiện như nâng cấp thường và được tính vào thợ làng chính.
- Đồ mới ra trong game có thể hiện dạng `#ID` cho tới khi bộ dữ liệu phát hành bản npm mới.
- Khi thêm hoặc bớt file của app, sửa danh sách `ASSETS` trong `sw.js` và tăng version cache (`coc-timer-v1` → `coc-timer-v2`) để bản offline nhận đủ file mới. `npm test` sẽ báo nếu `ASSETS` có file không tồn tại hoặc thiếu file JS.

This material is unofficial and is not endorsed by Supercell. For more information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy.
