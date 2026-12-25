# A-17.1 · Mở bản demo Stitch trên Windows

Dùng PowerShell tại thư mục gốc của checkout Stitch đã được DUKE nghiệm thu. Cần có sẵn Node.js từ 22.13, dependency theo lockfile, Prisma Client đã tạo, PostgreSQL và dữ liệu demo. Launcher không cài đặt, tạo kho, migrate, seed, upload hay đặt lại tài khoản.

## Kiểm tra trước khi mở

1. Đối chiếu nhánh và commit bằng `git status -sb` và `git log -1 --oneline`. Chỉ dùng một launcher tại một thời điểm. Không chạy đồng thời hai Next dev trong cùng checkout.
2. Chọn tệp cấu hình và thư mục gốc Wrangler đã được người vận hành xác nhận. Dùng ổ đĩa cục bộ, đường dẫn tuyệt đối, không dùng ổ mạng, junction, symlink, `..` hoặc dấu gạch cuối. Thư mục `--storage-state` phải chứa `v3\r2` có tệp SQLite. Không trỏ vào kho trống.
3. Launcher chỉ lấy `DATABASE_URL` từ tệp đã chỉ định. Không gõ URL hoặc mật khẩu vào dòng lệnh. Chỉ dùng cấu hình local trong checkout vì Next dev có cơ chế tự nạp tệp môi trường riêng. Không đặt khóa cloud vào checkout. Để trình diễn hoàn toàn offline, ngắt kết nối Internet và giữ loopback hoạt động.
4. Thay hai đường dẫn ví dụ bên dưới bằng đường dẫn đã xác nhận.

```powershell
$demo = @('--env-file', 'D:\Example\demo.env', '--storage-state', 'D:\Example\demo-state')
node --require tsx/cjs scripts/demo-launcher.ts --status @demo
$LASTEXITCODE
```

Mặc định và `--dry-run` tương đương `--status`. Chỉ kiểm tra thư mục, cấu hình, kết nối PostgreSQL ở chế độ chỉ đọc và HTTP loopback. Mã thoát **0** là sẵn sàng, **2** là còn thiếu dịch vụ, **1** là lỗi hoặc chưa xác minh được.

## Mở dịch vụ còn thiếu

Khi mã thoát là **2**, kiểm tra lại đường dẫn rồi chạy hai lệnh sau.

```powershell
node --require tsx/cjs scripts/demo-launcher.ts --start @demo
node --require tsx/cjs scripts/demo-launcher.ts --status @demo
```

Wrangler chạy local trước, sau đó Next dev. Launcher dùng binary trong checkout chứa script và chỉ mở dịch vụ chưa chạy. Ghi lại PID được in ra. Mỗi dịch vụ có khoảng 60 giây để sẵn sàng. Nếu khởi động dở, dịch vụ đã mở có thể còn chạy. Launcher không tự dừng hay khởi động lại tiến trình.

| Kiểm tra | Điều kiện |
|---|---|
| PostgreSQL | `127.0.0.1:5432`, DB `ca_mau_a03_dev`, role và chủ sở hữu `ca_mau_dev`, schema `public`, 64 địa bàn hoạt động |
| Worker | `127.0.0.1:8787`, bucket local `ca-mau-demo`, `remote: false`, phản hồi đúng dấu hiệu Worker |
| Next | `127.0.0.1:43120`, `/api/communes` có 64 mã khác nhau đúng phiên bản, `/api/heritage-collections` đúng cấu trúc và tổng số, `/truyen-thong` có mục lục Stitch đang công khai |

Mở [Bản đồ](http://127.0.0.1:43120/), [Truyền thống](http://127.0.0.1:43120/truyen-thong), [Bộ sưu tập](http://127.0.0.1:43120/bo-suu-tap) và [Quản trị](http://127.0.0.1:43120/admin). Dùng tài khoản hiện có. Kiểm tra một bài có ảnh trước khi trình diễn.

Nếu gặp mã **1**, kiểm tra lại bằng `--status` sau khi Next biên dịch xong. Đối chiếu PID và địa chỉ lắng nghe bằng `Get-NetTCPConnection -LocalPort 43120,8787 -State Listen`. Dừng quy trình nếu cổng lạ, dịch vụ lắng nghe ngoài loopback, sai kho hoặc chưa rõ tiến trình. HTTP chỉ xác nhận dấu hiệu ứng dụng, không chứng minh commit, DB hoặc thư mục lưu trữ mà tiến trình có sẵn đang dùng. Đối chiếu với người đã mở dịch vụ. Không tắt tiến trình lạ hoặc mở kho mới để xử lý lỗi.
