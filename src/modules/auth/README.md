# A-04 · Đăng nhập quản trị

Phạm vi phát triển. Một Admin có ID cố định `primary`, nhiều phiên độc lập. Không đăng ký công khai, không tạo tài khoản khi khởi động. Dùng nguyên schema A-03 và hợp đồng mục 3 của api-spec.md.

## Khởi động dev

1. Chuẩn bị PostgreSQL và Prisma theo [README](../../../README.md). Với checkout mới chạy `npm ci` và `npm run db:generate`. Giữ cấu hình DB trong tệp .env cục bộ được Git bỏ qua.
2. Trong PowerShell đặt `$env:APP_ORIGIN = 'http://localhost:3000'` cho phiên dev hoặc thêm APP_ORIGIN vào .env theo mẫu. Giá trị là origin chính xác, có giao thức, không đường dẫn, không dấu gạch chéo cuối. Nếu dùng IP, đặt origin khớp IP và cổng. Không suy ra origin từ request.
3. Chỉ quản trị viên được ủy quyền mới thực hiện quy trình cấp tài khoản dưới đây. Chạy `npm run dev -- --hostname localhost` rồi mở [trang đăng nhập](http://localhost:3000/admin/login). Kiểm tra tải lại /admin và đăng xuất. Không công khai Next dev hoặc dùng mật khẩu thật trong kiểm thử.

## Vận hành cục bộ

Các lệnh sau là xem trước. Chọn đúng một thao tác. Kiểm tra tên DB và trạng thái in ra trước khi quyết định áp dụng.

```powershell
npm run auth:admin -- bootstrap ca_mau_a03_dev --dry-run
npm run auth:admin -- recover ca_mau_a03_dev --dry-run
npm run auth:admin -- cleanup ca_mau_a03_dev --dry-run
```

- CLI mặc định xem trước. Để ghi cần thay `--dry-run` bằng `--apply` sau khi được phép. Chỉ nhận tên DB dev nêu trên hoặc DB test riêng. Kiểm tra loopback, cổng 5432, role, chủ DB, schema public và tên DB thực tế. Từ chối production và shadow. Không dùng CLI dev cho production.
- Bootstrap chỉ khi chưa có admin. Nhập tên và mật khẩu hai lần theo lời nhắc ẩn trong terminal tương tác. Tên được bỏ khoảng trắng hai đầu và chuyển chữ thường, tối đa 100 ký tự Unicode sau chuyển đổi. Dùng mật khẩu riêng dài 15–128 ký tự, giữ nguyên chữ hoa và khoảng trắng. Lưu trong kho mật khẩu được duyệt. Không truyền mật khẩu qua đối số, biến môi trường, tệp, log hay chat.
- Recovery chỉ với đúng username hiện có. Xác minh người yêu cầu qua kênh độc lập, ghi nhận người phê duyệt và thời điểm, dừng thao tác quản trị đang diễn ra. Dùng mật khẩu mới. Sau khi hoàn tất, xác nhận phiên cũ bị 401 trên GET session, đăng nhập lại và thử đăng xuất. Nếu có lỗi, kiểm tra lại trạng thái trước khi thử lại. Không đặt lại DB, không chia sẻ cookie và không khôi phục mật khẩu đã lộ.
- Cleanup đếm hoặc xóa các phiên hết hạn hay đã thu hồi. Chỉ áp dụng sau khi kiểm tra số lượng và chính sách lưu giữ. Không xóa Admin.
- Khi phải rollback, đóng truy cập quản trị, thu hồi phiên theo quy trình recovery đã được phép, kiểm tra không còn phiên dùng được rồi quay về bản ứng dụng trước A-04 (e53d4b5) qua quy trình phát hành. Không rollback schema hoặc dữ liệu A-03. Kiểm tra lại trang công khai và danh mục xã.

## Hợp đồng và bảo mật

| Request | Hành vi |
| --- | --- |
| POST /api/admin/auth/login | JSON username, password. Thành công 200 trả data.admin gồm id, username và data.expiresAt UTC. Sai thông tin trả 401 INVALID_CREDENTIALS chung. |
| GET /api/admin/auth/session | 200 cùng dữ liệu tối thiểu. Thiếu, hết hạn, bị thu hồi hoặc phiên trước lần đổi mật khẩu trả 401 UNAUTHENTICATED. Không gia hạn. |
| POST /api/admin/auth/logout | Gửi JSON `{}`. Thu hồi phiên hiện tại, hết hạn cookie cùng phạm vi. 204 kể cả khi lặp lại. |

Tất cả phản hồi auth dùng private, no-store. Hai POST cần Content-Type application/json, X-Admin-Request bằng 1 và Origin khớp APP_ORIGIN. Chỉ khi thiếu Origin mới xét Referer tuyệt đối. Từ chối CSRF với 403 FORBIDDEN. JSON giới hạn 4096 byte, sai định dạng trả 400. Không bật CORS mở. Không đưa token thô, hash, mật khẩu hay lỗi nội bộ vào JSON, log, trace hoặc ảnh.

Argon2id 19 MiB, t=2, p=1. Dùng cùng chi phí xác minh giả khi không khớp username. Hai tác vụ tối đa mỗi tiến trình, khoảng 38 MiB bộ nhớ làm việc Argon2 ngoài chi phí runtime. Nếu hết chỗ trả 429 kèm Retry-After. Đặt chỗ đồng bộ trước khi đọc DB và hash. Giới hạn 5 lần sai theo IP và tên chuẩn hóa, 20 theo IP trong 15 phút trượt. Từ lần sai thứ 5, tên tài khoản có thời gian chờ tăng từ 1 đến tối đa 60 giây. Các lượt bị chặn không kéo dài thời gian chờ. Bộ nhớ dev/test tối đa 4096 khóa, loại bỏ khóa hết hạn. Khi chưa có proxy được tin cậy, tất cả client dev dùng chung một nhóm IP. Bỏ qua X-Forwarded-For và X-Real-IP. Bộ đếm không tồn tại qua restart hoặc chia sẻ giữa tiến trình.

Token ngẫu nhiên 32 byte Base64URL chỉ gửi qua Set-Cookie, DB lưu SHA-256. Cookie host-only, Path=/, HttpOnly, SameSite=Lax, tên cm-admin ở dev. Chính sách production dùng __Host-cm-admin và Secure. Hạn tuyệt đối 8 giờ, làm tròn xuống giây để khớp Expires. Thu hồi tức thì khi kiểm tra request kế tiếp.

Login xác minh bên ngoài transaction, sau đó khóa Admin bằng FOR UPDATE và đối chiếu lại hash cùng username trước khi tạo phiên. Recovery tạo hash trước, lấy cùng khóa rồi đổi hash và thu hồi toàn bộ phiên trong một transaction. Không giữ khóa trong lúc tính hash hoặc gọi dịch vụ ngoài. Request đã được cấp quyền trước recovery có thể hoàn tất. Mutation tương lai phải tự kiểm tra CSRF và quyền ở server. Nếu yêu cầu không cho phép ghi sau recovery, khóa Admin trước rồi kiểm tra lại phiên và ghi trong cùng transaction, theo cùng thứ tự khóa. Guard giao diện không cấp quyền cho API.

## Kiểm thử độc lập

Hào hoặc quản trị viên PostgreSQL kiểm tra DB test chưa tồn tại, kết nối tới postgres trên 127.0.0.1 cổng 5432 và chạy riêng ngoài transaction một lần khi cần.

```sql
CREATE DATABASE ca_mau_a04_test OWNER ca_mau_dev;
```

Không cấp thêm quyền tạo DB cho role ứng dụng. Test dùng thông tin đăng nhập role dev cục bộ trong bộ nhớ và đặt cố định tên DB test. Không trỏ DATABASE_URL của phiên shell sang DB khác. Preflight và mỗi fixture kiểm tra đích, dừng nếu có dữ liệu không phù hợp. Chạy tuần tự, không dùng đồng thời DB test. Nếu test bị gián đoạn, kiểm tra thủ công nguồn gốc fixture còn sót trước khi dọn, tuyệt đối không reset.

```powershell
npm test
npm run auth:benchmark
npm run test:auth:ui
npm run auth:test:prepare
npm run test:auth:db
npm run test:auth:e2e
npm run lint
npm run typecheck
npm run build
```

Lệnh prepare chỉ triển khai migration A-03 có sẵn vào DB test đã qua kiểm tra. Fixture tạo singleton ngẫu nhiên và dọn đúng username sinh ra. Playwright chạy Edge headless ở loopback cổng 43104. Đừng bật trace hay ghi lại phiên chứa mật khẩu. Để kiểm tra riêng trạng thái khóa sau build, dùng phiên PowerShell riêng và xóa biến ngay sau kiểm tra.

```powershell
$env:A04_CLOSED_CHECK = '1'
try { npm run test:auth:e2e } finally { Remove-Item Env:A04_CLOSED_CHECK }
```

## Điều kiện trước production

Đăng nhập production bị khóa với 503 khi request qua CSRF, trang quản trị không cấp quyền. Không có fallback limiter bộ nhớ. Cần PO và SA phê duyệt limiter dùng chung, cách lấy IP qua proxy tin cậy, domain HTTPS và APP_ORIGIN thật. Chưa thêm bảng throttle. Phải đo Argon2 trên Linux đích theo RAM, số worker và tải đồng thời. Kiểm chứng cookie thực qua HTTPS, lưu bí mật, giám sát không lộ dữ liệu, retention, backup và diễn tập cấp tài khoản, recovery, thu hồi, rollback bằng công cụ production đã duyệt trước khi mở truy cập.
