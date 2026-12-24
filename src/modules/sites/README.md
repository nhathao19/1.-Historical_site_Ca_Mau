# A-05.3 · Quản trị di tích

Hai route `/api/admin/sites` và `/api/admin/sites/[id]` dùng phiên A-04 trên từng request. POST, PATCH và DELETE yêu cầu JSON, Origin hợp lệ và X-Admin-Request bằng 1. Các phản hồi quản trị đều đặt `private, no-store`. Quyền được kiểm tra lúc tiếp nhận yêu cầu. Theo quy ước A-04, thao tác đã được cấp quyền trước recovery có thể hoàn tất.

## Quy ước triển khai để PM rà soát

- Danh sách trả `{ items, nextCursor }`. Tìm theo chuỗi con trong tên, không phân biệt hoa thường. Cursor gắn với bộ lọc và thứ tự tên, UUID. Bản ghi xóa mềm chỉ hiện trong danh sách khi bật includeDeleted. Admin có thể xem chi tiết theo ID để theo dõi dọn tệp.
- Chi tiết, tạo và cập nhật trả `{ data }`. Slug do server tạo thử tên gốc, rồi hậu tố từ -2 đến -100. Slug chỉ định bị trùng trả 409 ngay. Slug của bản ghi đã xóa vẫn được giữ. PATCH không nhận slug. Trường văn bản tùy chọn nhận null để xóa. Bỏ milestones giữ nguyên, gửi [] để xóa toàn bộ mốc.
- Thao tác PATCH thay mốc trong cùng transaction với di tích. Xung đột ghi đồng thời trả 409 để client đọc lại. Không có kiểm tra phiên bản cho hai lần lưu nối tiếp.
- Admin nhận sizeBytes dạng số trong miền số nguyên an toàn của JavaScript, ngoài miền này nhận chuỗi thập phân. Chỉ media READY của di tích chưa xóa mới có thể có URL. URL admin là null khi thiếu cấu hình phân phối.
- DELETE ẩn di tích và đánh dấu media trong cùng transaction, giữ mốc và metadata. Sau commit, lớp [cleanup](../media/cleanup.ts) chỉ công nhận kết quả true từ bộ xóa object có tính idempotent. Chưa có bộ xóa thật ở A-05.3. Khi còn tệp chưa xác nhận, trả 202 PENDING và số lượng còn lại. Gọi lại DELETE để thử lại. Khi không còn tệp chờ, trả 200 COMPLETED. Không có worker tự động.

## Kiểm tra cục bộ

Dùng [DB test riêng của A-04](../auth/README.md) đã migrate và sạch. Chạy tuần tự, không chạy song song các suite dùng chung DB. Playwright tự mở Next dev trên loopback cổng 43108. Tài khoản và dữ liệu mẫu được tạo ngẫu nhiên, có kiểm tra đích trước khi ghi và dọn sau khi chạy.

```powershell
npm test
npx --no-install vitest run tests/admin-sites/db.test.ts
npx --no-install playwright test --config playwright.admin-sites.config.ts
npm run lint
npm run typecheck
npm run build
```

Bài PostgreSQL mô phỏng nhà cung cấp để kiểm tra lỗi, retry và xác nhận xóa. Bài HTTP kiểm tra trạng thái chưa có nhà cung cấp, không gọi R2.
