# Nghiệm thu A-20 / A-21

Ngày 25/12/2026. Phiên bản đã kiểm tra: A-20 PR #21, commit main `95e1a19`; A-21 PR #22, commit main `7b1daf5`. Chỉ demo local, không triển khai production.

## Tính năng và giới hạn

- Hành trình ảo: ba chủ đề với 4, 7 và 2 điểm đọc; tiến độ lưu localStorage, có tiếp tục, quay lại, khởi động lại. Chỉ dùng di tích công khai thuộc danh mục đã đối chiếu; không đưa địa điểm đơn vị đang hoạt động hay nội dung nhạy cảm vào hành trình.
- Trình chiếu: chọn hành trình hoặc 14 mục trong bộ sưu tập; ảnh khi sẵn có, nội dung đọc, nguồn, điều khiển toàn màn hình và bàn phím. Có kiểm tra bố cục màn hình trình chiếu.
- Ngày này trong lịch sử: đối chiếu ngày/tháng theo Asia/Ho_Chi_Minh; kiểm ngày hợp lệ, loại nhãn mơ hồ, không suy diễn ngày thiếu; chỉ các mốc di tích công khai thuộc danh mục đã đối chiếu. Khi không có mốc hôm nay, hiển thị tối đa ba mốc cùng ngày gần nhất sắp tới với nhãn tách biệt. Nếu truy vấn lỗi thì hiển thị thông báo thay vì dữ liệu giả.
- Không đổi schema, dữ liệu, media hoặc cấu hình triển khai của demo trong hai bản cập nhật.

## Kết quả kiểm thử kỹ thuật

| Phạm vi | Kết quả |
|---|---|
| A-20 unit | 223/223 |
| A-20 Playwright mới | 10/10 |
| A-21 unit cuối | 228/228, 25 tệp |
| A-21 lint / TypeScript / build | Đạt |
| A-21 Playwright hồi quy hành trình + theme | 16/16 |
| A-21 kiểm tra widget trực tiếp | 1440, 768, 390, 320 px; sáng/tối, nguồn, liên kết chi tiết; không tràn ngang hay lỗi JavaScript |
| A-21 smoke demo sau merge | 10/10 |

Kiểm tra A-21 với dữ liệu công khai thực tế ngày 25/12 và 30/12 cho mốc sắp tới 31/12; ngày 31/12 khớp mốc hôm nay. Thuật toán xử lý vòng năm và ngày nhuận trong unit test. Dữ liệu demo có 64 địa bàn, 20 hồ sơ di tích, 80 mốc, 28 bản ghi media và 14 di tích trong bộ sưu tập; dữ liệu chưa phải toàn bộ danh mục di tích tỉnh.

Ba ca Playwright tìm kiếm desktop (lỗi 503, phản hồi sai cấu trúc, số yêu cầu đang chờ trùng) từng không đạt ở cả bản gốc trước A-20 và bản ứng viên A-20, nên không được diễn giải là toàn bộ hồi quy đều đạt. Không thuộc phạm vi A-21.

## Trước buổi trình diễn

1. Kiểm tra `npm run demo:status` cùng các tham số đã đối chiếu; nếu cần, khởi động theo README. Chạy `npm run demo:smoke`.
2. Mở trang chủ, cuộn dưới bản đồ để xem Ngày này trong lịch sử; chọn mốc, mở bài đọc và đối chiếu nguồn.
3. Kiểm tra Hành trình và Trình chiếu toàn màn hình; dùng mũi tên, Space và Escape; lưu ảnh dự phòng nếu máy chiếu hoặc trình duyệt gặp trục trặc.
4. Không sửa nội dung thật ngay trước buổi demo. Chỉ triển khai chính thức sau khi có phê duyệt, rà soát nguồn, quyền, bảo mật và phương án vận hành.
