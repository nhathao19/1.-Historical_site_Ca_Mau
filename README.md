# Historical site Ca Mau

Ứng dụng Next.js cho tra cứu di tích Cà Mau. A-03 bổ sung PostgreSQL, Prisma và bộ nạp địa giới. Trang chủ vẫn là khung A-02. Xem [biên bản A-03](A-03-handover-status.md) để biết kết quả và tình trạng đóng gói.

## Đăng nhập quản trị A-04

Xem [hướng dẫn cấu hình, kiểm thử và khôi phục](src/modules/auth/README.md) cùng [kết quả thử nghiệm và ảnh giao diện](docs/a04/README.md). Chỉ dùng trên máy phát triển. Cần khai báo `APP_ORIGIN` khớp chính xác với origin trên trình duyệt. Không có tài khoản mặc định. Các bài kiểm thử ghi dữ liệu A-04 yêu cầu DB riêng `ca_mau_a04_test`.

## Chạy A-03 trên máy phát triển

Đã chạy với Node 26.15.1, npm 11.21.3 và PostgreSQL 19.0. Dùng DB dev cục bộ riêng. Tài khoản ca_mau_dev cần quyền tạo đối tượng trong schema public của ca_mau_a03_dev trên 127.0.0.1 cổng 5432. Giữ nguyên .env nếu đã cấu hình. Khi thiết lập mới, dùng [.env.example](.env.example) làm mẫu và mã hóa URL phần mật khẩu. Không ghi thông tin kết nối vào Git hoặc nhật ký. Lệnh migration chỉ áp dụng SQL đã lưu. Không cần quyền tạo DB hay đặt lại shadow.

Git đã lưu [GeoJSON Cà Mau](public/geo/ca-mau-2026.10.8-v1.geojson), [manifest](public/geo/manifest.json), thông báo MIT và CSV đối chiếu. Chạy `npm run communes:validate` để kiểm tra bản đã checkout trước khi nạp. Lệnh này chạy ngoại tuyến sau khi cài dependency và sinh Prisma Client. Nếu tệp vắng mặt hoặc sai checksum, dừng import và kiểm tra lại bản checkout.

Chạy tại thư mục gốc và kiểm tra kết quả từng lệnh. Prisma CLI đọc DATABASE_URL từ môi trường hoặc tệp .env cục bộ, kể cả ở bước validate và generate. Git chỉ lưu mẫu .env.example.

```powershell
npm ci
npm run db:validate
npm run db:generate
npm run db:preflight
npm run communes:validate
npm run db:migrate
npm run communes:import
npm run communes:verify
```

Preflight chỉ đọc, báo phiên bản và số bảng public. DB mới có 0 bảng, sau migration có 6 bảng nghiệp vụ và bảng lịch sử của Prisma. Kiểm tra lịch sử nếu đã có bảng khác. Import sẽ dừng nếu có mã, tỉnh hoặc phiên bản ngoài phạm vi. Khi cập nhật địa giới cần review danh mục, mapping, manifest và checksum cùng nhau.

## Kiểm tra

```powershell
npm test
npm run test:db -- --reporter=verbose
npm run test:map
npm run lint
npm run typecheck
npm run build
```

Vitest integration thực hiện hai lần nhập trên dev và tạo rồi dọn đúng một Site mẫu. Playwright tự mở máy chủ cục bộ ở cổng 43103, dùng Edge headless với WebGL phần mềm. Đóng phiên map:check thủ công trước khi chạy Playwright. Ảnh mới được lưu trong test-results. Xem [ảnh đã nghiệm thu kỹ thuật](docs/a03/).

Để xem thủ công, chạy `npm run map:check` và mở [bản đồ nội bộ](http://127.0.0.1:43103). Dừng bằng Ctrl+C. Máy chủ riêng chỉ nghe trên loopback và từ chối cấu hình production. `npm run dev` khởi động Next.js riêng. `npm start` phục vụ bản Next.js đã build.

## Cấu trúc

- [Schema](prisma/schema.prisma) và [migration](prisma/migrations/20261224000100_initial_schema/migration.sql) quản lý bảng, FK, enum và CHECK.
- [Kiểm tra snapshot](src/modules/communes/boundary-validation.ts) đối chiếu [CSV công khai](data/references/doi-chieu-64-don-vi.csv) với GeoJSON được duyệt.
- [Importer](src/modules/communes/commune-import.ts) ghép mã chuỗi, không đổi UUID hay slug đã cấp.
- [Máy chủ kiểm tra](scripts/map-check.ts) cung cấp MapLibre và số di tích công khai theo xã cho Playwright.
- [Nguồn ranh giới](https://tinhthanhpho.com/data/wards-96.geojson) theo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Đã đổi chiều vòng ngoài và bỏ bốn tọa độ lặp. Giữ [thông báo MIT](public/geo/LICENSE-thanglequoc.txt) khi phân phối.

## Media A-05.4 trên máy phát triển

Các route dưới `/api/admin/media` dùng phiên A-04, origin trùng `APP_ORIGIN`, `X-Admin-Request: 1` và `Content-Type: application/json`. Giới hạn JSON là 8 KiB. Chỉ gửi metadata qua Next.js. Không ghi cookie, khóa hoặc URL đã ký vào log, Git hay ảnh chụp.

### Thiết lập phía server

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

### Kiểm tra ngoại tuyến

Chạy lần lượt trong PowerShell với DB test riêng `ca_mau_a04_test` đã migration, ban đầu trống. Playwright chỉ dùng loopback. Chế độ ký tạo thông tin thử ngẫu nhiên, không gửi request đến R2.

```powershell
npm test
node_modules\.bin\vitest.cmd run --no-file-parallelism tests/media/db.test.ts tests/admin-sites/db.test.ts tests/sites-db
$env:A054_OFFLINE_SIGN='0'
node_modules\.bin\playwright.cmd test --config playwright.media.config.ts
$env:A054_OFFLINE_SIGN='1'
node_modules\.bin\playwright.cmd test --config playwright.media.config.ts
Remove-Item Env:A054_OFFLINE_SIGN
node_modules\.bin\playwright.cmd test --config playwright.admin-sites.config.ts
npm run lint
npm run typecheck
npm run build
```

## Nạp tám điểm cho demo cục bộ

Sau khi sinh Prisma Client, chạy migration và nạp địa giới A-03, chạy tại thư mục gốc dự án bằng PowerShell.

```powershell
node_modules\.bin\tsx.cmd scripts/demo-seed.ts --dry-run
node_modules\.bin\tsx.cmd scripts/demo-seed.ts --apply
```

Bỏ cờ tương đương `--dry-run` (transaction chỉ đọc). Kiểm tra danh sách `WOULD_CREATE` trước khi áp dụng.
Lệnh chỉ nhận DB `ca_mau_a03_dev` tại 127.0.0.1:5432 do `ca_mau_dev` sở hữu. Phải khớp 64 địa bàn đang hoạt động và đúng sáu mã địa bàn cùng tên trong [dữ liệu demo](scripts/demo-data.ts).
Lần đầu tạo tối đa tám di tích, công trình tưởng niệm công khai cùng mười sáu mốc lịch sử, không có media. Chạy lại sẽ `SKIP` slug đã tồn tại ở đúng địa bàn, kể cả di tích đã xóa mềm. Slug thuộc địa bàn khác sẽ chặn cả đợt. Lệnh không cập nhật, xóa hay khôi phục bản ghi.
