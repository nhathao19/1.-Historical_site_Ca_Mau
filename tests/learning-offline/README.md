# Offline Regression Fixtures — Tìm di tích & Explorer

Bộ test Playwright này dùng 100% dữ liệu giả (synthetic) và mock toàn bộ `/api/*` + `/geo/*` qua `page.route()`. Không kết nối DB thật, không đọc `.env`, không gọi `route.fetch()`, và tự chặn mọi request ngoài `http://127.0.0.1:43119` hoặc non-`GET`.

## Cách chạy (do DUKE thực thi riêng)

1. Mở terminal 1 tại root repo, chạy Next.js server cô lập trên cổng `43119` (không dùng DB thật):

```powershell
$env:NEXT_TELEMETRY_DISABLED = "1"
npm.cmd run start -- --hostname 127.0.0.1 --port 43119
```

2. Mở terminal 2 tại root repo, chạy bộ test offline (Edge `msedge`):

```powershell
npx.cmd --no-install playwright test --config playwright.learning-offline.config.ts
```

Tùy chọn đổi trình duyệt (nếu cần):

```powershell
$env:OFFLINE_BROWSER = "msedge"
npx.cmd --no-install playwright test --config playwright.learning-offline.config.ts
```

## Phạm vi & giới hạn

- `tests/learning-offline/site-search.spec.ts`: CTA `Tìm di tích` (scope `main`), nav `aria-current`, validation không bắn request, query tiếng Việt có dấu/khoảng trắng, phân trang `20 + 3` (`Xem thêm`), empty, `503` + retry, malformed response + retry, truy vấn cũ chậm vs truy vấn mới, chặn spam duplicate pending, điều hướng sang `/di-tich/{slug}` mock, chống tràn ngang ở `390px` và `320px`.
- `tests/learning-offline/explorer.spec.ts`: lỗi API catalog + retry, deadline 12 giây (dùng `page.clock`), lỗi API danh sách di tích của xã + retry, lọc địa phương có dấu/khoảng trắng, focus bàn phím sau chọn/quay lại xã và sau retry.
- Tất cả test Explorer dùng `disableWebGL(page)` và geometry synthetic 64 xã / 88 polygon parts, nên không kiểm chứng bản đồ WebGL thật hay dữ liệu thật trong DB.
- Không có `webServer` trong config để tránh tự khởi động hoặc tái sử dụng nhầm server thật.
