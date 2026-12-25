# A-12.1 · Bài viết di tích

Chỉ thử trên checkout riêng và ca_mau_a04_test. Chưa áp dụng cho bản demo. Không cần thay đổi kho tệp, seed hoặc danh sách trên bản đồ.

## Cách biên tập

1. Dùng **Giới thiệu** làm đoạn dẫn. Thêm phần, nhập tiêu đề nếu cần và ngăn các đoạn bằng dòng trống. Nút Lên và Xuống thay đổi thứ tự các phần.
2. Lưu di tích và mốc mới trước. Tải tệp bằng luồng cũ, đợi Sẵn sàng và lưu mô tả thay thế cho người dùng trình đọc màn hình.
3. Trong **Bố trí tư liệu**, chọn tối đa một ảnh đầu bài, đặt tệp dưới phần hoặc mốc đã lưu, hoặc chọn Cuối bài để gỡ liên kết. Sắp xếp các tệp bằng Lên và Xuống. Chú thích, tác giả và URL nguồn HTTPS nằm dưới hình. Lưu thay đổi và xem trang công khai. Chỉ dùng tư liệu có quyền sử dụng.
4. Xóa phần hoặc mốc đưa tệp về cuối bài. Nút xóa tệp riêng vẫn yêu cầu xác nhận và dùng quy trình xóa media hiện có. Kiểm tra kỹ trước khi lưu vì nội dung công khai ngay. Chỉ một người sửa mỗi lần.

## Hợp đồng bổ sung

Migration duy nhất thêm cột Site.article JSONB nullable, không default, không backfill. Bố cục thuộc về một bài và được thay nguyên khối trong giao dịch lưu bài. Mảng lưu thứ tự, còn metadata lưu trữ, altText và trạng thái vẫn thuộc SiteMedia. JSONB tránh đổi quan hệ của bảng hiện có. Tính toàn vẹn của tham chiếu JSON do service kiểm tra, không có FK bên trong JSON. Không ghi trực tiếp bằng SQL.

POST và PATCH admin nhận thêm article tùy chọn, gồm hai mảng sections và placements. GET chi tiết trả thêm bố cục khi có. Không đổi danh sách, cách chọn ảnh bìa trên bản đồ hay luồng ký upload.

- sections gồm id UUID do editor tạo, heading dạng chuỗi có thể rỗng và body bắt buộc. Không diễn giải HTML.
- placements gồm mediaId UUID duy nhất, target là hero, gallery, section:<UUID> hoặc milestone:<UUID>. caption, credit và source là chuỗi tùy chọn. Mỗi tệp chỉ đặt một lần. Media READY chưa đặt tự vào cuối bài theo displayOrder rồi id. Sau khi lưu bố cục, thứ tự placements ưu tiên trong mỗi vị trí.
- Bỏ article khi PATCH giữ bố cục. Gửi hai mảng rỗng để bỏ phần và vị trí tùy chỉnh. Mốc cũ gửi kèm id. Backend khóa Site, xác minh quyền sở hữu ID rồi thay nguyên tập mốc với cùng UUID để hỗ trợ hoán đổi thứ tự. Client cũ gửi mốc không id tạo UUID mới, tệp của mốc cũ về cuối bài. Không ghép theo tên hoặc sortOrder.
- Từ chối vị trí sai, mã trùng, tệp khác bài, chưa sẵn sàng hoặc video làm ảnh đầu bài. Khi xóa tệp, tham chiếu cũ có thể còn trong JSON nhưng bị loại khỏi kết quả đọc và lần lưu bố cục kế tiếp. Không dùng đường dẫn tùy ý để nhúng media. Với bài cũ chưa có article, giữ phần giới thiệu, mốc, giá trị giáo dục, nguồn và cách hiển thị thư viện cũ.

## Phát hành và quay lui, chỉ sau khi được duyệt

1. Giữ nguyên checkout b943119 và state demo làm dự phòng. Dừng ghi, chờ PUT xong, dừng đúng Wrangler trước khi sao lưu đồng bộ. Lưu bản PostgreSQL dạng custom, state Wrangler, mã phiên bản và checksum ngoài Git ở nơi bảo mật. Thử phục hồi vào môi trường riêng, đối chiếu dữ liệu, tài khoản, tư liệu và các liên kết.
2. Xác nhận đúng DB, owner, lịch sử và SQL chờ áp dụng. Chỉ khi PM chấp thuận mới dùng quy trình migrate deploy của dự án cho đúng đích. Không dùng db push, reset, seed hay cấp lại admin. Sinh client theo schema mới, dùng checkout mới và đúng cấu hình loopback. Kiểm tra lại các bài cũ trước khi mở quyền ghi.
3. Nếu phải quay lui, chặn ghi, giữ nguyên cột JSONB và dữ liệu mới. Chạy lại checkout cũ ở chế độ vận hành chỉ đọc, không cho client cũ ghi đè mốc. Bản cũ không hiển thị các phần mới. Không DROP cột hoặc ghi đè DB bằng backup. Nếu cần khôi phục, phục hồi bản đồng bộ vào đích riêng, đối chiếu thay đổi sau backup và xin duyệt chuyển đổi.

## Phase 2 đề xuất

Story chỉ cần tiêu đề, đoạn dẫn, bố cục, media và mốc tùy chọn. Có thể cấp dữ liệu từ bài truyền thống độc lập theo slug, không có communeId, tọa độ hay điểm trên bản đồ. Nếu cần quản trị upload, phải duyệt mô hình sở hữu tệp riêng trước. Không gắn nhờ vào Site hoặc nới kiểm tra quyền sở hữu hiện tại.
