# Historical site Ca Mau

Bản đồ giáo dục truyền thống Cà Mau và quản trị di tích. Hướng dẫn này dành cho **demo local** trên Windows. Bản dựng production vẫn chặn đăng nhập. Không dùng dịch vụ cloud, tunnel hoặc thông tin xác thực R2 thật.

## Bản phát hành demo hiện hành — 25/12/2026

Phiên bản chức năng A-21 ([PR #22](https://github.com/nhathao19/1.-Historical_site_Ca_Mau/pull/22)) kế thừa A-20 ([PR #21](https://github.com/nhathao19/1.-Historical_site_Ca_Mau/pull/21)) và giao diện Stitch sáng/tối.

- [Trang chủ](http://127.0.0.1:43120/): bản đồ, tìm kiếm và **Ngày này trong lịch sử** ngay dưới bản đồ; nếu ngày hiện tại chưa có mốc, hiện mốc kỷ niệm gần nhất sắp tới với nhãn phân biệt.
- [Hành trình khám phá di sản](http://127.0.0.1:43120/hanh-trinh): ba hành trình ảo theo chủ đề, theo dõi tiến độ trên trình duyệt; không phải chỉ đường thực địa.
- [Trình chiếu](http://127.0.0.1:43120/trinh-chieu): toàn màn hình, chuyển slide bằng nút hoặc phím mũi tên; Escape để thoát.
- [Bộ sưu tập](http://127.0.0.1:43120/bo-suu-tap), [tìm kiếm](http://127.0.0.1:43120/tim-kiem), bài đọc, [quản trị](http://127.0.0.1:43120/admin).

Bản demo đã nghiệm thu gồm 64 địa bàn, 14 di tích trong bộ sưu tập đã đối chiếu, 228 unit test, 16 ca hồi quy hành trình/theme và 10 smoke test đạt. Xem [biên bản QA A-20/A-21](docs/RELEASE-A20-A21-QA.md) để biết phạm vi, giới hạn và hướng dẫn diễn tập. Dữ liệu local không nằm trong Git; chưa triển khai production.

## A-17.3 · Demo Stitch offline trên Windows

Dùng PowerShell tại thư mục gốc của checkout Stitch đã duyệt. Cần có sẵn các gói, Prisma Client, PostgreSQL và kho Wrangler đúng với dữ liệu demo. Ngắt Internet, giữ kết nối loopback. Không chạy thêm Next dev trong cùng checkout hoặc hai Worker cùng dùng một kho.

Thay hai đường dẫn minh họa bằng tệp cấu hình và **thư mục trạng thái đã có** trên máy. Giữ dấu `--` để npm chuyển cờ cho launcher. Không đưa mật khẩu hoặc URL kết nối vào dòng lệnh.

```powershell
npm run demo:status -- --env-file "D:\Example\demo.env" --storage-state "D:\Example\demo-state"
$LASTEXITCODE
```

Mã **0** nghĩa là đã sẵn sàng, chuyển thẳng tới bước smoke. Mã **1** báo lỗi, hãy kiểm tra theo [hướng dẫn launcher](scripts/demo-launcher.md). Chỉ khi mã là **2** mới cần mở dịch vụ thiếu.

```powershell
npm run demo:start -- --env-file "D:\Example\demo.env" --storage-state "D:\Example\demo-state"
```

Khi launcher báo sẵn sàng, chạy lệnh sau.

```powershell
npm run demo:smoke
```

Smoke chỉ gửi GET đến ứng dụng `127.0.0.1:43120` và Worker `127.0.0.1:8787`. Mỗi yêu cầu chờ tối đa 15 giây. Lệnh không theo chuyển hướng, không đăng nhập và không cần tệp môi trường. Mã **0** khi mọi mục đạt, **1** khi có lỗi. Nếu Next vừa biên dịch lần đầu và hết thời gian, kiểm tra lại trạng thái rồi chạy lại smoke.

Kiểm tra trực tiếp trong cửa sổ riêng tư để tránh dùng phiên đăng nhập từ cổng khác.

1. Mở [bản đồ](http://127.0.0.1:43120/), xác nhận có 64 xã, phường và chọn thử một địa bàn.
2. Mở [bộ sưu tập](http://127.0.0.1:43120/bo-suu-tap) khi chưa lọc. Đối chiếu số di tích với tổng smoke báo, chọn một bài lịch sử và kiểm tra phần nội dung.
3. Mở một bài có ảnh, kiểm tra ảnh và chú thích trong khi máy vẫn offline. Smoke kiểm tra MIME và phần đầu của một ảnh bìa, không xác nhận trình duyệt vẽ được ảnh hay chạy JavaScript.
4. Mở [truyền thống](http://127.0.0.1:43120/truyen-thong) và [quản trị](http://127.0.0.1:43120/admin). Khi chưa đăng nhập, trang quản trị phải chuyển đến biểu mẫu đăng nhập.

## A-11 · Quy trình cũ trên cổng 43112

Chỉ dùng phần này để tham khảo bản cũ. Khi trình diễn Stitch trên cổng 43120, dùng quy trình A-17.3 ở trên.

- [ ] Chọn đúng checkout đã được PM duyệt. Nếu bản cũ đang chạy ở 3000, giữ nguyên tiến trình và thư mục đó. Chỉ khởi động bản mới sau khi PM xác nhận. Ví dụ dưới dùng cổng riêng 43112.
- [ ] Kiểm tra Node, npm, PostgreSQL và cổng. Máy kiểm thử dùng Node 26.15.1, npm 11.21.3, PostgreSQL 19.0, Wrangler 4.177.0 và Edge. Mở PowerShell tại thư mục gốc.
- [ ] Giữ nguyên `.env` và tài khoản của Hào. Checkout mới cần cấu hình DB cục bộ theo [.env.example](.env.example) qua kênh bảo mật. Không hiển thị URL kết nối hoặc mật khẩu. Không dùng DB test làm DB demo. Tên DB và cổng bên dưới là đích cố định của các lệnh cục bộ.
- [ ] Với DB demo **đã có dữ liệu**, kiểm tra chỉ đọc như dưới đây. Không migrate, import, seed hoặc tạo lại admin. Nếu thiếu gói, thực hiện bước cài trên checkout riêng ở phần thiết lập.
- [ ] Chọn đúng thư mục trạng thái Wrangler đi kèm DB. Dữ liệu tệp không nằm trong Git hoặc PostgreSQL. Không chạy hai Wrangler trên cùng thư mục.

```powershell
git status -sb
node --version
npm --version
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 3000,43112,8787,5432 } |
  Select-Object LocalAddress,LocalPort,OwningProcess
npm run db:preflight
npm run communes:validate
npm run communes:verify
```

Dừng khi một lệnh lỗi. DB đã chuẩn bị có 7 bảng public gồm lịch sử Prisma và 64 địa bàn khớp snapshot. Trước khi thêm bản ghi trình diễn, kiểm tra trang chủ và so với bộ mẫu gồm 8 di tích ở 6 địa bàn, 16 mốc và 13 liên kết nguồn.

### Khởi động khi được duyệt

**Terminal 1** chạy Wrangler chỉ trên loopback. Giữ cấu hình [binding](local-r2/wrangler.json) với `remote: false` và thông tin giả có sẵn. Không dùng `--remote`.

```powershell
$env:WRANGLER_SEND_METRICS='false'
node_modules\.bin\wrangler.cmd dev --config local-r2/wrangler.json --local --ip 127.0.0.1 --port 8787 --inspector-port 0 --persist-to .wrangler/state --log-level none --show-interactive-dev-session=false
```

**Terminal 2** tại cùng checkout. Đảm bảo các biến `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` và `MEDIA_DELIVERY_ORIGIN` đều trống. Chỉ bật chế độ local trước khi khởi động Next dev. Các giá trị sau chỉ áp dụng cho terminal này.

```powershell
$env:APP_ORIGIN='http://127.0.0.1:43112'
$env:NEXT_PUBLIC_LOCAL_R2='1'
$env:MEDIA_IMAGE_MAX_BYTES='10485760'
$env:MEDIA_VIDEO_MAX_BYTES='52428800'
npm run dev -- --hostname 127.0.0.1 --port 43112
```

Mở [bản đồ](http://127.0.0.1:43112/) và [quản trị](http://127.0.0.1:43112/admin) trong hồ sơ trình duyệt riêng để tránh trùng cookie cùng host ở cổng 3000. Dùng tên đăng nhập và mật khẩu hiện có của chủ dự án. Không có tài khoản mặc định. Không bootstrap, recover hay reset tài khoản đã có. Xem [quy trình A-04](src/modules/auth/README.md) nếu máy mới chưa có tài khoản.

### Trình diễn và kết thúc

1. Chọn Phường Bạc Liêu trên bản đồ, mở khu lưu niệm nhạc sĩ Cao Văn Lầu, đọc mốc và xem nhóm **Nguồn tư liệu**. Tại Phường Tân Thành, phân biệt ba di tích với hai bài đọc truyền thống. Mở nguồn ngoài cần Internet, tra cứu nội dung đã lưu không cần truy cập nguồn ngoài.
2. Chỉ khi được phép ghi vào DB demo, đăng nhập và tạo **một di tích thử có tên và slug riêng**. Ghi lại slug để tránh xóa nhầm. Tên và xã/phường là bắt buộc. Lưu là công khai ngay. Thêm mốc có thứ tự khác nhau, sửa nội dung, kiểm tra trang công khai trong thẻ mới.
3. Tải ảnh hoặc video không âm thanh được phép sử dụng. Đợi **Sẵn sàng**, lưu mô tả và thứ tự, tải lại trang công khai. Không dùng tệp riêng tư. Không gửi đường dẫn PUT đã ký cho người khác.
4. Xác nhận tên và slug rồi chỉ xóa bản ghi vừa tạo. Trang công khai phải ẩn ngay. Nếu nhận 202, đợi đủ 360 giây từ lúc tạo **tệp cuối cùng** rồi chọn **Gồm cả đã xóa → Xem → Thử xóa lại các tệp**. Không có tác vụ tự dọn. URL cũ có thể còn hoạt động trước khi xóa vật lý. Xóa mềm vẫn giữ slug.
5. Đăng xuất, dừng đúng hai tiến trình vừa mở bằng Ctrl+C tại từng terminal. Không dừng demo cũ hoặc đóng toàn bộ Node.

**Chỉ một người chỉnh sửa mỗi lần.** Kiểm tra `updatedAt` trước khi ghi không khóa được khoảng giữa GET và PATCH. Nếu phát hiện xung đột, sao chép phần cần giữ rồi tải lại. Phiên hết hạn có thể làm mất thay đổi chưa lưu. Không lưu bản nháp cục bộ.

### Khi gặp lỗi

- Cổng bận hoặc Next báo khóa thư mục → kiểm tra PID, đúng checkout và cổng. Dùng worktree riêng. Không xóa khóa hay dừng tiến trình chưa xác định.
- 401 → đăng nhập lại. 403 → đối chiếu đúng giao thức, IP và cổng của `APP_ORIGIN`, không dùng lẫn localhost và 127.0.0.1. 429 → chờ theo `Retry-After`.
- Tải tệp lỗi → kiểm tra Wrangler 8787, cờ local, hai giới hạn byte, cấu hình cloud trống. Khởi động lại Next sau khi đổi biến. Với tệp chờ xác minh, thử **Xác minh lại**. Tệp lỗi MIME/kích thước phải xóa và tải lại. Không tự đổi URL hay bỏ header ký.
- 503 khi đăng nhập bằng `npm start` là cơ chế chặn production. Chỉ dùng Next dev cho demo. Nếu addon native lỗi, đối chiếu phiên bản Node rồi chạy lại `npm ci` và sinh Prisma Client trong checkout đã dừng.
- **Sao lưu và khôi phục** chỉ khi chủ dự án duyệt. Dừng ghi và chờ hết PUT đang chạy, dừng Wrangler trước khi sao chép. Tạo bản sao PostgreSQL bằng `pg_dump -Fc -W` với lời nhắc mật khẩu ẩn và sao lưu đồng thời đúng `.wrangler/state` cùng mã commit, phiên bản và checksum địa giới. Lưu ngoài Git, mã hóa và hạn chế quyền vì DB chứa dữ liệu xác thực. Kiểm tra danh mục với `pg_restore --list`, phục hồi thử vào DB trống cô lập và thư mục state riêng. Đối chiếu phiên bản, số bản ghi và tệp trước khi đề nghị chuyển đổi. Không ghi đè DB đang dùng hoặc nới guard. Không cần tạo bản dump để chạy demo thường ngày.

## Thiết lập checkout mới

Chạy trong checkout đang dừng, đã có cấu hình local hợp lệ. Dùng `ca_mau_dev` trên `127.0.0.1:5432`, DB `ca_mau_a03_dev`, schema `public`. Không đặt mật khẩu trong lệnh. Dừng ngay nếu preflight sai đích hoặc số bảng không như dự kiến.

```powershell
npm ci
npm run db:validate
npm run db:generate
npm run db:preflight
npm run communes:validate
```

**Chỉ cho DB demo trống đã được chủ dự án duyệt khởi tạo.** Kiểm tra quyền sở hữu, preflight có 0 bảng và đúng đích trước bước ghi. Migration áp dụng SQL đã lưu, không dùng reset hay sửa shadow. Import địa giới ghi trực tiếp sau kiểm tra snapshot, không có cờ dry-run. Lệnh dry-run bên dưới chỉ áp dụng cho tám di tích.

```powershell
npm run db:migrate
npm run communes:import
npm run communes:verify
node_modules\.bin\tsx.cmd scripts/demo-seed.ts --dry-run
```

Đối chiếu `WOULD_CREATE` với [dữ liệu demo](scripts/demo-data.ts). Chỉ khi đúng và được phép nạp mới chạy riêng `node_modules\.bin\tsx.cmd scripts/demo-seed.ts --apply`. Slug đã có ở đúng địa bàn sẽ được bỏ qua, kể cả khi xóa mềm. Sai địa bàn sẽ dừng cả giao dịch.

## A-10 · Kiểm tra lại trong worktree riêng

Cần Edge, DB trống đã migration `ca_mau_a04_test` do `ca_mau_dev` sở hữu trên loopback và cổng thử còn trống. Tạo DB test riêng nếu đã được duyệt, dùng `npm run auth:test:prepare` chỉ khi cần khởi tạo. Chạy từng lệnh, dừng nếu lỗi. Lưu riêng bằng chứng cần giữ vì Playwright dọn thư mục kết quả khi bắt đầu. Không chạy `npm run test:db` trong đợt QA này vì bài A-03 ghi vào dev. Không chạy song song các suite dùng chung fixture hoặc Next dev.

```powershell
node_modules\.bin\tsx.cmd scripts/auth-preflight.ts
node_modules\.bin\prisma.cmd migrate status --config prisma.a04.config.ts
npm run lint
npm run typecheck
npm test
node_modules\.bin\vitest.cmd run --no-file-parallelism tests/auth-db tests/admin-sites/db.test.ts tests/media/db.test.ts tests/sites-db
npm run test:map
npm run test:auth:e2e
node_modules\.bin\playwright.cmd test --config playwright.admin-sites.config.ts
$env:A054_OFFLINE_SIGN='0'
node_modules\.bin\playwright.cmd test --config playwright.media.config.ts
$env:A054_OFFLINE_SIGN='1'
node_modules\.bin\playwright.cmd test --config playwright.media.config.ts
Remove-Item Env:A054_OFFLINE_SIGN
node_modules\.bin\playwright.cmd test --config playwright.local-media.config.ts
node_modules\.bin\tsx.cmd scripts/auth-preflight.ts
npm run build
$env:A04_CLOSED_CHECK='1'
node_modules\.bin\playwright.cmd test --config playwright.auth.config.ts
Remove-Item Env:A04_CLOSED_CHECK
node_modules\.bin\playwright.cmd test --config playwright.learning.config.ts
```

MapLibre 43103 và bản đọc công khai 43110 dùng dữ liệu demo **chỉ đọc**. Hồi quy public giả lập một số lỗi API, còn kiểm tra mốc và nguồn cần đủ bộ mẫu. Auth 43104, CRUD 43108, media ngoại tuyến 43109 và UI 43111 dùng DB test. Với kiểm thử tự động, giữ cờ local và các biến cloud trống ngoài cấu hình test. Dùng riêng trạng thái Wrangler trong worktree QA. Không chia sẻ `.wrangler/state` với demo. Test UI kết thúc ở 202 có thể còn tệp tạm trong state QA. Bộ vòng đời riêng chờ hơn 6 phút để kiểm tra 404 thật. Không bật trace hoặc ghi token, URL ký hay mật khẩu vào nhật ký.

## Cấu trúc

Xem thêm [biên bản A-03](A-03-handover-status.md) và [kiểm thử A-04](docs/a04/README.md).

- [Schema](prisma/schema.prisma) và [migration](prisma/migrations/20261224000100_initial_schema/migration.sql) quản lý bảng, FK, enum và CHECK.
- [Kiểm tra snapshot](src/modules/communes/boundary-validation.ts) đối chiếu [CSV công khai](data/references/doi-chieu-64-don-vi.csv) với GeoJSON được duyệt.
- [Importer](src/modules/communes/commune-import.ts) ghép mã chuỗi, không đổi UUID hay slug đã cấp.
- [Máy chủ kiểm tra](scripts/map-check.ts) cung cấp MapLibre và số di tích công khai theo xã cho Playwright.
- [Nguồn ranh giới](https://tinhthanhpho.com/data/wards-96.geojson) theo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Đã đổi chiều vòng ngoài và bỏ bốn tọa độ lặp. Giữ [thông báo MIT](public/geo/LICENSE-thanglequoc.txt) khi phân phối.

## Media A-05.4 trên máy phát triển

Các route dưới `/api/admin/media` dùng phiên A-04, origin trùng `APP_ORIGIN`, `X-Admin-Request: 1` và `Content-Type: application/json`. Giới hạn JSON là 8 KiB. Chỉ gửi metadata qua Next.js. Không ghi cookie, khóa hoặc URL đã ký vào log, Git hay ảnh chụp.

### Cấu hình R2 thật để tham khảo, ngoài phạm vi demo local

- Dùng [mẫu biến môi trường](.env.example). Giữ `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` ở server. Chỉ cấp quyền đọc và ghi object cần thiết trong đúng bucket riêng. [SDK v3](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/) dùng region `auto` và endpoint `https://<account>.r2.cloudflarestorage.com`. Không mở public bucket. `MEDIA_DELIVERY_ORIGIN` là origin HTTPS riêng cho URL phân phối.
- Đề xuất cho demo là `MEDIA_IMAGE_MAX_BYTES=10485760` (10 MiB, JPEG/PNG/WebP) và `MEDIA_VIDEO_MAX_BYTES=52428800` (50 MiB, MP4/WebM). Đây là ngưỡng kỹ thuật điều chỉnh theo môi trường. Thiếu ngưỡng tương ứng hoặc cấu hình ký sẽ trả `503`. Không có cấu hình storage thì xác minh tệp mới cũng trả `503`.
- [CORS của bucket](https://developers.cloudflare.com/r2/buckets/cors/) chỉ cho đúng origin của trình duyệt, gồm cả cổng, phương thức `PUT` và hai header `Content-Type`, `If-None-Match`. Không dùng wildcard. Ví dụ dưới đây chỉ khớp khi `APP_ORIGIN` là `http://127.0.0.1:3000`.

```json
[{
  "AllowedOrigins": ["http://127.0.0.1:3000"],
  "AllowedMethods": ["PUT"],
  "AllowedHeaders": ["Content-Type", "If-None-Match"]
}]
```

### Giao thức và dọn tệp

1. `POST /api/admin/media/upload-intents` nhận `siteId`, `mediaType`, `mimeType`, `sizeBytes` và tùy chọn `fileName`, `altText`. Tệp mới có thứ tự 0. Tên tệp chỉ dùng để kiểm tra đầu vào. Khi nhận `201`, dùng [URL ký sẵn](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) trong 300 giây. Gửi nguyên File/Blob bằng PUT cùng `requiredHeaders`, không kèm cookie hoặc FormData. Trình duyệt tự đặt `Content-Length` theo số byte đã ký. [If-None-Match](https://developers.cloudflare.com/r2/api/s3/conditional-operations/) có giá trị `*` để ngăn ghi đè khi key còn tồn tại.
2. `POST /api/admin/media/{id}/complete` với `{}` đối chiếu HEAD với DB. Chỉ `READY` được hiển thị. Nếu thiếu object, thử lại sau khi PUT xong. Sai MIME hoặc kích thước sẽ chuyển `FAILED`, cần DELETE để dọn rồi tạo intent mới. HEAD kiểm tra metadata, chưa kiểm định nội dung nhị phân.
3. `PATCH /api/admin/media/{id}` sửa `altText` hoặc `displayOrder` khi đã READY. Gửi `null` để xóa mô tả. Trường bỏ qua giữ nguyên.
4. `DELETE /api/admin/media/{id}` hoặc xóa di tích ẩn media ngay. Chờ tối thiểu 300 + 60 giây từ `createdAt` trước khi xóa object để hạn chế dùng lại URL. Khi nhận `202`, gọi lại DELETE sau khoảng chờ hoặc khi storage phục hồi. `200` sau khi đã xác nhận object vắng mặt. Không có worker tự dọn.

Chưa bật production. Cần kiểm tra trực tiếp CORS, chữ ký PUT, HEAD, DELETE và quyền R2 trong môi trường được phép. PUT khởi động trước khi URL hết hạn có thể hoàn tất muộn kể cả sau HEAD. Cần quy trình đối soát object mồ côi, upload bỏ dở và cache CDN trước khi phát hành. Xác thực production A-04 vẫn đóng.

### Giới hạn của [Wrangler local](https://developers.cloudflare.com/r2/local-development/)

- S3 dùng `http://127.0.0.1:8787/cdn-cgi/local/r2/s3`, region `auto` và path-style. Trình duyệt gửi File hoặc Blob, hai header bắt buộc và độ dài do trình duyệt xác định. HEAD đối chiếu MIME và số byte, chưa kiểm định nội dung nhị phân.
- Chỉ chấp nhận URL phân phối local có dạng `http://127.0.0.1:8787/cdn-cgi/local/r2/public/ca-mau-demo/media/<uuid>` khi opt-in ở development. Production giữ HTTPS và không hỗ trợ cờ local.
- Wrangler lọc origin loopback, mọi cổng. Bản đã thử trả `204` kèm `Access-Control-Allow-Origin: *` cho preflight loopback và `403` cho origin ngoài. Không áp dụng cách cấu hình này cho R2 thật. Đừng dùng dữ liệu riêng tư vì endpoint public cho phép đọc trực tiếp khi biết key.
- DELETE trả `202` và ẩn media khỏi API công khai ngay. URL cũ có thể còn đọc được tới lúc DELETE được gọi lại sau 300 giây hiệu lực PUT cộng 60 giây chờ. Sau khi xóa vật lý, kiểm tra cả HEAD và GET trả `404`. Chưa có worker tự dọn hoặc bảo đảm cho PUT đang truyền quá hạn.
