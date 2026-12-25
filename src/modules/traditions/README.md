# A-12.2 · Chuyên đề và bài đọc

## Thiết kế

Hai bài gốc giữ đường dẫn `/truyen-thong#llvt-ca-mau` và `/truyen-thong#trung-doan-896`. Bài đọc dùng chung Story, ArticleEditor và MediaPanel với di tích. Chuyên đề không có xã, địa chỉ hay tọa độ. Không dùng ảnh khi chưa có tư liệu phù hợp.

Mỗi TraditionArticle lưu tiêu đề, đoạn dẫn, danh sách URL HTTPS, các mốc và bố cục JSONB. UUID của phần và mốc giữ nguyên khi sắp xếp. Slug bất biến. Khi bỏ một phần hoặc mốc trong trình soạn thảo, tư liệu của nó về cuối bài. Cập nhật cần version từ updatedAt và kiểm tra lại sau khóa hàng.

Migration `20261225000200_traditions` thêm bảng và khóa ngoại traditionId vào SiteMedia. Cột siteId cho phép NULL đồng thời CHECK bắt buộc đúng một trong hai khóa. Giữ nguyên hàng và objectKey hiện có. Có thay đổi ràng buộc trên bảng đang dùng, cần cửa sổ bảo trì. API cũ chỉ thấy tệp site. API chuyên đề khóa bài cha, lọc đúng chủ sở hữu và từ chối liên kết chéo.

API quản trị tại `/api/admin/traditions` hỗ trợ GET danh sách và POST với {edition}. Tại `/{id}` có GET, PATCH toàn bài với {edition,version} và DELETE với {}. Các đường dẫn `/{id}/media/upload-intents`, `/{id}/media/{file}/complete` và `/{id}/media/{file}` dùng cùng hợp đồng tệp di tích, lấy chủ sở hữu từ đường dẫn. Kiểm tra session, Origin và X-Admin-Request như luồng di tích. Tệp chỉ hiện khi READY. Xóa trả 202 khi chờ dọn và có thể thử lại sau TTL 300 giây cộng 60 giây dự phòng.

## Kiểm thử cục bộ

Dùng cấu hình DB local do chủ dự án quản lý. Các lệnh DB sau dùng guard của A-04, chỉ chạy trên ca_mau_a04_test trống, 127.0.0.1:5432, owner ca_mau_dev. Chạy tuần tự và không chạy test:db của A-03.

```sh
npm ci
npx prisma generate --config prisma.a04.config.ts
npm run auth:test:prepare
node --require tsx/cjs scripts/traditions.ts --dry-run
npm run lint
npm run typecheck
npm test
npx vitest run tests/traditions/db.test.ts tests/media/db.test.ts tests/admin-sites/db.test.ts tests/admin-sites/article.test.ts --no-file-parallelism
npx playwright test --config playwright.admin-sites.config.ts
npx playwright test --config tests/traditions/playwright.config.ts
npm run build
```

Next test dùng 43108. Đặt A12_PHOTO_DIR tới thư mục ảnh duyệt có manifest.json, cong.jpg, vuon.jpg và tuong.jpg nếu muốn kiểm tra ảnh Cao Văn Lầu. Playwright phục vụ ảnh qua fixture, không sao chép chúng vào Git. Wrangler test riêng dùng 18789 và .wrangler/tradition-test. Không đổi host cho phép của trình tải tệp trong app. Bài test Wrangler gọi service qua SDK, không dùng form trình duyệt. Cleanup test chỉ dọn fixture riêng. Không rút ngắn thời hạn URL trong ứng dụng.

Lệnh nhập mặc định chạy ngoại tuyến. Cờ `--apply-test` chỉ dùng khi cần giữ bản mẫu trên DB thử riêng. Hai slug đã tồn tại sẽ bỏ qua kể cả bản đã ẩn. Không dùng cờ này trước bộ kiểm thử cần DB trống.

## Chuyển demo sau phê duyệt riêng

1. Dừng ghi trong cửa sổ bảo trì đã duyệt, ghi nhận commit, số bài, mốc, tệp từng trạng thái và phiên bản địa giới. Sao lưu DB và state R2 đồng bộ tại nơi được bảo vệ. Xác nhận khôi phục thành công ở bản sao biệt lập trước khi nâng cấp.
2. Trên bản sao đã xác minh, đọc SQL và kiểm tra lịch sử migration, tạo lại Prisma Client rồi dùng migrate deploy với cấu hình đúng đích được duyệt. Không dùng reset hoặc db push. Kiểm số lượng bản ghi cũ, tệp cũ còn nguyên siteId và không có traditionId. Kiểm lại bản đồ, bài di tích, hai anchor và quyền admin. Lặp lại trên demo chỉ khi DUKE duyệt đích và lịch chuyển.
3. Trong `/admin?tab=traditions`, chọn Biên tập bản gốc cho từng bài còn thiếu, xác minh nội dung rồi lưu. Không nhập lại seed di tích. Lưu là đăng công khai. Khi DB thiếu bản gốc, trang đọc dùng nội dung tích hợp. Nếu DB đã cấu hình nhưng truy vấn thất bại, chỉ hiển thị thông báo lỗi. Chế độ ngoại tuyến không cấu hình DB chỉ có ngoài production. Khi DB đọc được, bản đã xóa chỉ hiện thông báo ngừng đăng tại anchor cũ.
4. Xác minh thủ công trên môi trường demo được phép với kho tương ứng. Chỉ thử tải, thay đổi caption, xóa và dọn sau 360 giây trên bài thử được duyệt. Không triển khai production.
5. Nếu cần quay lui, đóng ghi, bảo toàn bản sau nâng cấp cùng state tương ứng. Chuyển về bản 8520951 với bản khôi phục DB và kho trước nâng cấp đã kiểm tra. Không dùng client cũ ghi vào bảng đã có tệp chuyên đề. Đối chiếu mọi chỉnh sửa phát sinh trước khi mở ghi. Không xóa bảng mới hoặc tệp để quay lui.
