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
