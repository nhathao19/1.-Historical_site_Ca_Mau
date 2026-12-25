# A-12.1b · Gói bốn bài

Chạy ở gốc checkout. Mặc định `node --require tsx/cjs scripts/editorial/import.ts --dry-run` chỉ dựng bản xem trước từ seed trong Git. ID mô phỏng không phải dữ liệu PostgreSQL. Không nạp seed. Xem danh sách tại pack.ts, nguồn đánh số theo thứ tự trong từng bài tại content.ts.

Chỉ sau khi DUKE xác nhận backup, khôi phục độc lập, migration A-12.1 và cho phép thử trên bản phục hồi.

1. Dùng cấu hình local đã bảo vệ. CLI lấy thông tin kết nối qua localUrl và thay tên DB cố định **trước** khi mở client. Chạy `node --require tsx/cjs scripts/editorial/import.ts --restore-dry-run`. Giao dịch chỉ đọc xác minh đúng ca_mau_a12_restore, ca_mau_dev là user và owner, public trên 127.0.0.1:5432. Đối chiếu kế hoạch, lưu SHA-256 của snapshot và nội dung dự kiến.
2. Khi được duyệt, chạy cùng lệnh với `--apply-restore <SHA-256>` thay cho cờ dry-run. Không có chế độ áp dụng vào demo. Khóa bốn Site theo slug, so lại snapshot, cập nhật trong một giao dịch Serializable. Chỉ chấp nhận seed nguyên vẹn hoặc đúng kết quả gói này. Nếu có thay đổi biên tập, kể cả placements, dừng để DUKE đối chiếu. Không xóa bài, mốc hoặc media.
3. Trước khi gắn ảnh, kiểm tra lại dry-run trả bốn SKIP, 18 mốc, 8 ID cũ giữ nguyên. Kiểm tra nguồn theo gói mới vì bài kiểm thử đối chiếu seed A-10 vẫn dùng nội dung gốc. Các bài ngoài danh sách phải giữ nguyên.
4. Sau duyệt riêng, dùng môi trường admin cô lập đã xác nhận trỏ đúng bản phục hồi và kho local riêng. Upload ba ảnh Bạc Liêu theo manifest ngoài Git qua intent, PUT đã ký và complete. Chỉ gắn ảnh READY, lưu alt, chú thích, credit và liên kết trang tệp. Giữ liên kết giấy phép trong danh sách nguồn. Chưa có ảnh được phép cho ba bài Tân Thành. Không dùng state của demo.
