# A-04 · Biên bản kiểm tra dev

Nhánh feature/a-04-admin-authentication từ e53d4b56660804d0855c8e33b956388da80c6862. Ngày 24/12/2026 đã kiểm chứng trên DB test riêng và Edge. Sẵn sàng để PM rà soát dev. Chưa cho phép production. Xem [quy trình vận hành và lệnh kiểm tra](../../src/modules/auth/README.md).

| Kiểm tra | Kết quả cục bộ |
| --- | --- |
| npm ci, db:generate | Đạt với Node 26.15.1, npm 11.21.3, Prisma 7.10.1 và argon2 0.45.3 trên Windows x64. npm cảnh báo allowScripts và ESLint 9 đã hết hỗ trợ. |
| auth:benchmark sau npm ci | 12 lô mỗi mức. Trung vị 29 ms cho một lượt và 30 ms cho cặp chạy song song. Đỉnh RSS tiến trình 111264 KiB. |
| npm test | 23/23 gồm 11 unit A-04 và 12 unit A-03. Kiểm tra cả cookie production, tình huống hash cũ, header giả, đặt chỗ đồng thời, 429, CSRF, cutoff phiên, guard CLI. |
| test:auth:e2e | 7/7 Edge gồm 5 bài ẩn danh và 2 bài có phiên thật. Trang công khai, redirect 307, session 401, CSRF 403, logout lặp 204, gửi form, đăng nhập, tải lại, kiểm tra cookie, thu hồi, hết hạn, 429 và JSON tối thiểu. |
| A04_CLOSED_CHECK=1 | 1/1 trên next start cục bộ. Login 503, không Set-Cookie, admin chuyển hướng. |
| CLI | Dry-run bootstrap thành công khi trống, cleanup báo 0 sau dọn. Đã kiểm tra bootstrap và recovery qua hàm nghiệp vụ trên tài khoản test. Chưa nhập mật khẩu bằng terminal tương tác. |
| communes:validate và hồi quy MapLibre | 64/64, 55 xã, 9 phường, 88 phần, SHA-256 đạt. Playwright 6/6 trên desktop và mobile với danh mục trong RAM. |
| lint, typecheck, build | Đạt. Hai trang admin và ba endpoint auth đều dynamic. |
| auth:test:prepare | Chỉ áp dụng 20261224000100_initial_schema. Chạy lại không còn migration chờ. |
| test:auth:db | 4/4 trên PostgreSQL. Bootstrap singleton, nhiều phiên, SHA-256, hạn 8 giờ, thu hồi, dọn phiên, hai tình huống race và rollback recovery. |

## Bằng chứng kiểm tra sau khi có DB riêng

- Guard xác nhận `127.0.0.1:5432/ca_mau_a04_test`, schema public, role và owner đều là `ca_mau_dev`. Trước migration có 0 đối tượng người dùng được kiểm tra. Sau kiểm thử có đúng 7 bảng. Bảng `_prisma_migrations` có một migration hoàn tất. Admin, AdminSession, Commune, Site, SiteMedia và SiteMilestone đều có 0 dòng. Không có bảng throttle. Mỗi fixture tạo tên ngẫu nhiên, kiểm tra đúng đích trước khi tạo và chỉ xóa singleton khớp tên đó.
- Đã ép recovery hoàn tất sau xác minh Argon2 và trước insert. Đăng nhập bằng hash cũ trả 401, không phát cookie. Khi hai thao tác chạy đồng thời không còn phiên cũ hợp lệ. Một bài khác gây lỗi sau cập nhật phiên trong transaction và xác nhận hash lẫn phiên cũ được giữ nguyên sau rollback.
- Đăng nhập qua form, tải lại /admin và đọc session thành công. Cookie dev HttpOnly, SameSite=Lax, Path=/, khớp host, đối chiếu được SHA-256 với DB. Expires trên HTTP khớp chính xác hạn trong DB. Đã thấy Edge lưu lệch 821 ms trong một lượt nên chỉ cho phép lệch dưới 2 giây khi so đồng hồ trình duyệt. JSON login và session chỉ có id, username, expiresAt theo envelope đã duyệt. Logout sai Origin bị 403 và phiên còn dùng được. Phiên hết hạn hoặc thu hồi trả 401 và chuyển màn hình về login. Năm lần sai trả 401, lượt thứ sáu trả 429 kèm Retry-After.
- Lần đầu Playwright nạp Prisma Client qua CommonJS gặp lỗi import.meta. Chỉ dùng tsx có sẵn cho fixture. Kiểm tra JSON bằng API client riêng để tránh đọc body sau khi chuyển trang. Lỗi fixture chỉ báo vị trí dòng, không ghi nội dung driver. Không sửa mã chạy của ứng dụng trong lượt này.
- Để tránh kết nối dev và shadow, đợt hồi quy này chạy nguyên các bài tests/e2e/map.spec.ts với tài sản MapLibre và GeoJSON thật trên loopback. Máy chủ thử tạm cấp /catalog từ snapshot đã xác minh, ID ngẫu nhiên, số di tích giả lập bằng 0. Lần đầu máy chủ tạm chưa tách query string khi tìm worker. Sau khi sửa máy chủ tạm, cả 6 bài đạt. Chưa chạy lại đối chiếu DB dev A-03 trong lượt này.
- SHA-256 GeoJSON là `94387c3e833a9eec2193f5c60c3824597e891b276502c26a958a3880891a374a`. Không đổi prisma, public và data so với e53d4b5. Các điều kiện production về limiter dùng chung, proxy, HTTPS, benchmark Linux và diễn tập vận hành vẫn giữ nguyên.

## Ảnh đăng nhập trống

[Desktop 1280 × 800](login-1280.png) · [Mobile 390 × 844](login-390.png)

Không có thay đổi schema, migration, tài liệu baseline hoặc dữ liệu GIS. Không có tài khoản mặc định, không tạo tài khoản thật. Chưa triển khai nghiệp vụ A-05 hoặc thiết kế A-06.
