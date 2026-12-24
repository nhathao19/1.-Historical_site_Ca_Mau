# A-04 · Biên bản kiểm tra dev

Nhánh feature/a-04-admin-authentication từ e53d4b56660804d0855c8e33b956388da80c6862. Chưa nghiệm thu PostgreSQL A-04, chưa cho phép production. Xem [quy trình vận hành và lệnh kiểm tra](../../src/modules/auth/README.md).

| Kiểm tra | Kết quả cục bộ |
| --- | --- |
| npm ci, db:generate | Đạt với Node 26.15.1, npm 11.21.3, Prisma 7.10.1 và argon2 0.45.3 trên Windows x64. npm cảnh báo allowScripts và ESLint 9 đã hết hỗ trợ. |
| auth:benchmark sau npm ci | 12 lô mỗi mức. Trung vị 29 ms cho một lượt và 30 ms cho cặp chạy song song. Đỉnh RSS tiến trình 111264 KiB. |
| npm test | 23/23 gồm 11 unit A-04 và 12 unit A-03. Kiểm tra cả cookie production, tình huống hash cũ, header giả, đặt chỗ đồng thời, 429, CSRF, cutoff phiên, guard CLI. |
| test:auth:ui | 5/5 Edge. Trang công khai, redirect 307, session 401, CSRF 403, logout lặp 204, hiển thị và gửi form sai định dạng. |
| A04_CLOSED_CHECK=1 | 1/1 trên next start cục bộ. Login 503, không Set-Cookie, admin chuyển hướng. |
| CLI | Thử dry-run với tên shadow bị từ chối đúng dự kiến trước kết nối. Chưa chạy thao tác cấp hay khôi phục thật. |
| communes:validate và test:map | 64/64, 55 xã, 9 phường, 88 phần, SHA-256 đạt. Playwright 6/6. Không chạy lại bài A-03 ghi vào dev. |
| lint, typecheck, build | Đạt. Hai trang admin và ba endpoint auth đều dynamic. |
| auth:test:prepare | Dừng trước migration vì chưa có ca_mau_a04_test, role không có CREATEDB. |
| test:auth:db và E2E có phiên | Chờ DB riêng. Chưa xác nhận khóa hàng, recovery, cleanup và vòng đời phiên trên PostgreSQL thật. |

## Ảnh đăng nhập trống

[Desktop 1280 × 800](login-1280.png) · [Mobile 390 × 844](login-390.png)

Không có thay đổi schema, migration, tài liệu baseline hoặc dữ liệu GIS. Không có tài khoản mặc định, không tạo tài khoản thật. Chưa triển khai nghiệp vụ A-05 hoặc thiết kế A-06.
