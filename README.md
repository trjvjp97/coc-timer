# CoC Timer

Web theo dõi thời gian nâng cấp Clash of Clans cho nhiều acc. Web cho biết còn bao lâu thì xong từng công trình, nghiên cứu, linh thú…, thợ hay Lab nào đang trống, cùng trạng thái trợ thủ và Clock Tower. Hai acc mặc định tự tải bản export mới nhất từ link jstash ghi trong `accounts.json`, nên mở trên máy nào cũng thấy cùng dữ liệu. Acc khác thì dán JSON vào web.

Web đang chạy tại **https://coc.huutri.xyz/**.

## Tính năng

- **Acc mặc định:** `accounts.json` ghi tên và link jstash của từng acc. Mỗi lần mở web (và mỗi lần mở lại app từ nền, tối đa mỗi phút một lần), web tải bản mới nhất từ các link này, rồi lưu lại một bản để xem được khi offline.
- **Nhập JSON:** dán JSON export của acc bất kỳ. Nhập lại cùng acc thì thay bằng bản mới hơn.
- **Dòng thời gian:** mục của mọi acc xếp theo giờ xong. Khối "Cần làm ngay" gom mục đã xong, thợ rảnh, Lab/Pet House/Star Lab trống, trợ thủ chưa giao việc hoặc có lượt mới, và Clock Tower sẵn sàng. Mỗi acc chia thành dòng "Làng chính" và dòng "Làng thợ xây" (Builder Base).
- **Theo acc:** mỗi acc một thẻ gồm chỗ trống của từng làng, các mục đang chạy, trợ thủ và Clock Tower. Đổi tên và xoá acc ngay trên thẻ. Acc mặc định bị xoá sẽ được tải lại ở lần đồng bộ kế tiếp (khi mở hoặc mở lại app, cách lần trước ít nhất 1 phút), nên nút Xoá cũng là cách tải lại từ đầu khi bản đã lưu bị sai.
- **Tô dòng sắp xong:** dòng còn ≤ 8 giờ có vạch và nền vàng, dòng còn ≤ 2 giờ có vạch và nền đỏ, số đếm ngược màu đỏ in đậm. Áp dụng ở cả Dòng thời gian và thẻ acc, màu tự đổi khi qua mốc. Muốn đổi mốc thì sửa `NEAR_MS` và `SOON_MS` trong `js/status.js`.
- Mục được gán Builder's Apprentice hoặc Lab Assistant lặp lại (⚡) được ước tính giờ xong (dấu `~`).
- Tên mục lấy từ bộ dữ liệu [clash-of-clans-data](https://github.com/chiefpansancolt/clash-of-clans-data) (MIT) và tự cập nhật, không cần sửa code.
- Cài như app (PWA), xem được khi không có mạng.

## Cập nhật dữ liệu

1. Trong Clash of Clans, vào **Settings → More Settings → Data Export** rồi bấm **Copy**.
2. Với acc mặc định: mở đúng link jstash của acc đó, thay nội dung bằng JSON vừa copy rồi lưu. Lần mở web sau trên mọi máy sẽ tự lấy bản mới.
3. Với acc khác: mở web, bấm **＋ Nhập JSON**, dán vào rồi bấm **Lưu**.

Thêm, bớt hay đổi link acc mặc định thì sửa `accounts.json` rồi commit:

```json
[
  { "name": "Main account", "url": "https://j.jstash.app/..." },
  { "name": "Sub account", "url": "https://j.jstash.app/..." }
]
```

Link nên nằm trên `https://j.jstash.app`, vì CSP trong `index.html` chỉ cho web gọi tới host này. Muốn dùng host khác thì thêm host đó vào `connect-src` của CSP.

Mỗi link chỉ gắn với một acc. Nội dung link đổi sang acc khác thì acc cũ của link bị xoá và thay bằng acc mới. Hai link chứa cùng một acc thì web không dùng link nào trong hai link đó và chân trang báo "trùng acc với link khác". `name` chỉ dùng khi acc được thêm (lần đầu, hoặc thêm lại sau khi bị xoá hay sau khi link đổi acc, lúc đó tên tự đặt trước đây mất); acc đã lưu giữ tên đang có (đổi tên ngay trên thẻ). Bỏ một acc khỏi `accounts.json` thì các máy đã có acc đó vẫn giữ nó, không còn được cập nhật, cho tới khi bấm Xoá.

## Chạy trên máy

Cần [Node.js](https://nodejs.org) 20 trở lên.

```bash
npm start   # static server tại http://localhost:8080 (lần đầu cần mạng để tải gói serve)
npm test    # chạy unit test
```

Không mở trực tiếp `index.html` bằng double-click: trình duyệt chặn ES module khi mở qua `file://`.

## Cấu trúc

| File | Vai trò |
|---|---|
| `index.html`, `style.css` | Giao diện |
| `accounts.json` | Danh sách acc mặc định: tên và link jstash |
| `js/parse.js` | Đọc JSON export thành snapshot |
| `js/estimate.js` | Ước tính giờ xong khi có trợ thủ |
| `js/status.js` | Chỗ trống, việc cần làm, sự kiện sắp tới |
| `js/names.js` | Tải và cache bảng ID → tên |
| `js/remote.js` | Tải bản export mới nhất của acc mặc định |
| `js/accounts.js` | Lưu danh sách acc trong localStorage |
| `js/format.js` | Định dạng thời gian |
| `js/app.js` | Nối giao diện với logic |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA: cài lên màn hình chính, chạy offline |
| `tests/` | Unit test (`node --test`) |

Thiết kế chi tiết nằm ở `docs/superpowers/specs/2026-12-06-coc-timer-design.md` (mục 14: giới hạn đã biết).

## Deploy lên GitHub Pages

Miễn phí với repo **public**. Mỗi lần push code, trang tự cập nhật.

1. Tạo repo mới tại https://github.com/new, ví dụ đặt tên `coc-timer`. Chọn **Public** và không tick "Add a README file".
2. Gộp nhánh làm việc vào `main` (nếu đang làm trên nhánh khác), rồi đẩy `main` lên (thay `<username>` bằng tên tài khoản GitHub của bạn):

   ```bash
   git remote add origin https://github.com/<username>/coc-timer.git
   git push -u origin main
   ```

3. Trên GitHub, mở repo → **Settings** → **Pages**. Ở mục **Build and deployment**, chọn **Source: Deploy from a branch**, branch **`main`**, thư mục **`/ (root)`**, rồi bấm **Save**.
4. Chờ 1–2 phút. Web chạy tại `https://<username>.github.io/coc-timer/`; link này cũng hiện ở đầu trang **Settings → Pages**.

Cập nhật web: sửa code → `git commit` → `git push`, rồi chờ 1–2 phút.

Nếu ai đó dùng lại repo này cho acc của họ, hãy sửa `accounts.json` (hoặc để `[]`) và xoá file `CNAME` (tên miền riêng của chủ repo). Nếu không, web sẽ tải hai acc mặc định của chủ repo.

### Tên miền riêng (tuỳ chọn)

Repo này dùng `coc.huutri.xyz`, với DNS quản lý trên Cloudflare:

1. Ở nơi quản lý DNS, thêm bản ghi **CNAME**: tên `coc`, trỏ tới `<username>.github.io` (không kèm tên repo). Trên Cloudflare, để **DNS only** (đám mây xám); bật proxy thì GitHub thường không cấp được chứng chỉ HTTPS.
2. Trên GitHub, mở repo → **Settings** → **Pages** → **Custom domain**, nhập tên miền rồi bấm **Save**. Khi hiện "DNS check successful" thì tick **Enforce HTTPS** (web cần HTTPS để service worker và cài lên màn hình chính hoạt động).
3. GitHub tự thêm file `CNAME` vào nhánh `main` trên GitHub. Chạy `git pull` trước lần push tiếp theo.
4. Nên xác minh tên miền ở **Settings** của tài khoản (không phải của repo) → **Pages** → **Add a domain**, rồi thêm bản ghi TXT mà GitHub đưa. Việc này chặn người khác chiếm tên miền con nếu sau này gỡ trang mà quên xoá bản ghi DNS.

Link `https://<username>.github.io/coc-timer/` tự chuyển sang tên miền riêng. Trình duyệt coi tên miền mới là một trang khác: acc mặc định tự tải lại, còn acc nhập tay và tên tự đặt ở link cũ không chuyển theo.

## Cài lên điện thoại

Mở https://coc.huutri.xyz/ trên điện thoại khi đang có mạng, để web tải và lưu đủ file cho lúc offline:

- **iPhone (Safari):** bấm **Chia sẻ** (có thể nằm trong menu **…**) → **Thêm vào màn hình chính**.
- **Android (Chrome):** bấm menu **⋮** → **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**).

## Lưu ý và giới hạn

- Mỗi trình duyệt trên mỗi máy lưu riêng: acc mặc định tự có ở mọi máy, còn acc nhập tay chỉ có ở máy đã nhập. Trên iPhone, Safari và app đã thêm vào màn hình chính cũng lưu riêng.
- Cần trình duyệt đời mới: iPhone/iPad từ iOS 16, hoặc Chrome, Edge, Firefox, Safari bản phát hành từ cuối năm 2022 trở đi. Bản cũ hơn có thể không tải được acc mặc định và tên mục.
- JSON là ảnh chụp tại lúc export. Dùng gem hay sách để xong sớm thì phải export và cập nhật lại.
- JSON không có thông tin potion: nếu lúc export đang dùng Builder Potion hay Research Potion thì thực tế xong sớm hơn web tính. Nên export lại sau khi hết potion.
- Giờ có dấu `~` là ước tính khi có trợ thủ, dựa trên chu kỳ 23 giờ lấy từ nguồn bên thứ ba. Web ghi "lượt mới" thay cho "sẵn sàng", vì JSON không cho biết trợ thủ đã được dùng trong ngày chưa. Tên Prospector và Alchemist có thể bị đổi chỗ cho nhau do bộ dữ liệu thiếu ID.
- Town Hall đang nâng cấp khi vũ khí chưa max sẽ ghi "nâng TH hoặc vũ khí", vì JSON không phân biệt hai trường hợp này.
- Gear Up hiện như nâng cấp thường và được tính vào thợ làng chính.
- Web dựa vào giờ trên máy: giờ máy sai thì đếm ngược sai. Bản export có thời gian sau giờ máy quá 24 giờ bị từ chối.
- Acc có dữ liệu lưu bị hỏng sẽ bị bỏ qua khi đọc; nhập lại JSON là có lại. Acc mặc định thì tự có lại ở lần đồng bộ sau.
- Đồ mới ra trong game có thể hiện dạng `#ID` cho tới khi bộ dữ liệu phát hành bản npm mới.
- Repo public nên ai xem repo cũng thấy link jstash và dữ liệu hai acc mặc định. Nếu jstash cho sửa nội dung chỉ cần biết link, thì người khác cũng sửa được dữ liệu đó. Nếu biết tag của acc khác trên máy (kể cả acc nhập tay), họ còn có thể ghi đè rồi làm xoá acc đó; nhập lại từ game là có lại (xem mục 9.1 và 14 của file thiết kế).
- Các giới hạn còn lại (luật đếm thợ B.O.B và thợ Builder Base, thợ Goblin trong sự kiện…) xem mục 14 của file thiết kế.
- Khi thêm hoặc bớt file của app, sửa danh sách `ASSETS` trong `sw.js` và tăng version trong hằng `CACHE` (`coc-timer-v1` → `coc-timer-v2`) để bản offline nhận đủ file mới. `npm test` sẽ báo nếu `ASSETS` có file không tồn tại hoặc thiếu file JS.

This material is unofficial and is not endorsed by Supercell. For more information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy.
