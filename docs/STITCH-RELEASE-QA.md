# Checklist nghiệm thu — Bảo tàng số Cà Mau (A-16/A-17)

Ngày kiểm tra: 25/12/2026. Bản demo dành cho thuyết trình chạy **local**, không phải triển khai production.

## Giao diện và chức năng
- [x] Sáu màn hình từ thiết kế Stitch đã duyệt: bản đồ, bộ sưu tập, chi tiết di tích, tìm kiếm, quản trị, truyền thống.
- [x] Tìm kiếm trực tiếp từ trang chủ và trang tìm kiếm; gợi ý theo ký tự, bàn phím, tiếng Việt, trạng thái lỗi và tải dữ liệu.
- [x] Dữ liệu thật trên bản demo: 64 xã/phường hoạt động, 12 di tích trong bộ sưu tập; giữ nguồn tư liệu, nội dung, mốc thời gian, ảnh và hồ sơ lịch sử hiện có.
- [x] Font OFL được lưu local; favicon SVG/ICO trả HTTP 200; kiểm tra 1440 px, 390 px và 320 px, không tràn ngang trong các ca responsive.
- [x] Admin: phiên đăng nhập, CRUD, bài viết, hồ sơ lịch sử và luồng hiển thị công khai qua DB test riêng.

## Kiểm thử do DUKE thực hiện
- [x] ESLint và TypeScript đạt; build local thành công với cấu hình kiểm thử giả.
- [x] 205/205 unit test đạt (23 tệp).
- [x] Playwright public: 75 ca đạt, 5 ca mobile trùng lặp được skip có chủ đích; 2 ca mobile lỗi trong lượt đầy đủ đã được sửa và lặp lại 3 lần mỗi ca (6/6 đạt). Không bỏ assertions.
- [x] 7/7 ca đăng nhập và 5/5 ca Admin/reader đạt; 1 ca replay tài liệu riêng skip theo cấu hình. DB test được guard và kiểm tra 7 bảng trống trước/sau.
- [x] Demo thực tế: 10/10 smoke check HTTP chỉ đọc, Worker R2 nội bộ, ảnh bìa, chi tiết, tìm kiếm. Không có lỗi console/page trong smoke trình duyệt tìm kiếm cuối.
- [x] Không ghi hoặc migrate DB demo trong các ca nghiệm thu. Không mua dịch vụ, không deploy production.

## Vận hành demo
- [x] Checkout demo mới dùng `http://127.0.0.1:43120`; Worker local `127.0.0.1:8787`.
- [x] `npm run demo:status -- --env-file <path> --storage-state <path>` kiểm tra đúng local DB/kho/ứng dụng; chỉ dùng `demo:start` khi thiếu dịch vụ và đã đối chiếu đường dẫn. `npm run demo:smoke` kiểm tra HTTP chỉ đọc.
- [x] Giữ bản sao dữ liệu và lịch sử Git ngoài checkout. Không commit `.env`, bản sao DB, trạng thái Wrangler, ảnh QA hoặc bí mật.
- [ ] Trước buổi thuyết trình: xác nhận các dịch vụ sẵn sàng, diễn tập luồng demo và chuẩn bị PPT.