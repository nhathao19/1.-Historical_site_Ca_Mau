# A-12.5.2 · Nhập 8 ảnh giáo dục đã duyệt vào local R2 demo

CLI `scripts/editorial/local-media-apply.ts` chỉ chạy **sau khi** phase nội dung văn bản (`local-apply.ts`) đã hoàn tất (`10 skipped`).

## Chốt an toàn

- **Local only**: Bắt buộc `NEXT_PUBLIC_LOCAL_R2=1`, `NODE_ENV=development`; từ chối nếu có bất kỳ biến R2 cloud nào (`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `MEDIA_DELIVERY_ORIGIN`).
- **Endpoint cố định**: `http://127.0.0.1:8787/cdn-cgi/local/r2` và bucket `ca-mau-demo` (`remote: false` trong `local-r2/wrangler.json`). Chặn redirect (`redirect: "error"`) và mọi URL ngoài.
- **Đúng 8 ảnh đã duyệt** từ `expansion.ts` với plan hash `1b2e0379421286d8c25d90e9e7ca8f3dcc54dc6e1ede2c02314eb26711b430e6`. Re-hash bytes JPEG ngay trước upload; không tải URL nguồn; không đụng nội dung/ảnh 896 hoặc `historicalProfiles`.
- **Deterministic key**: `media/<uuid>` sinh từ `(planHash, slug, target, sha256)`. PUT có điều kiện `If-None-Match: *`, không ghi đè, không xóa object.
- **Chỉ gắn `READY` sau khi xác minh** `HEAD` (MIME `image/jpeg`, đúng size) và `GET` local (đúng SHA-256).

## Cách chạy

### 1. Dry-run (mặc định, chỉ đọc DB và local R2)

```powershell
$env:NODE_ENV = "development"
$env:NEXT_PUBLIC_LOCAL_R2 = "1"
node --require tsx/cjs scripts/editorial/local-media-apply.ts --review "<thư mục bản duyệt>"
```

Không ghi DB hay storage. Kiểm tra trạng thái dự kiến (`WOULD_UPLOAD_AND_ATTACH` / `WOULD_ATTACH_EXISTING` / `SKIP`).

### 2. Apply

```powershell
$env:NODE_ENV = "development"
$env:NEXT_PUBLIC_LOCAL_R2 = "1"
node --require tsx/cjs scripts/editorial/local-media-apply.ts `
  --review "<thư mục bản duyệt>" `
  --apply `
  --plan-hash 1b2e0379421286d8c25d90e9e7ca8f3dcc54dc6e1ede2c02314eb26711b430e6 `
  --backup-manifest "<đường dẫn backup-manifest.json>" `
  --confirm-local-apply ca_mau_a03_dev
```

### 3. Resume khi lỗi giữa chừng

- Nếu DB commit lỗi sau PUT, object deterministic tại `media/<uuid>` có thể vẫn còn trên local R2 (workflow **không tự xóa object**).
- Chạy lại đúng lệnh apply bước 2: script xác minh SHA-256 của object đã có và tiếp tục gắn `READY` (idempotent).
- Khi xong toàn bộ, chạy lại dry-run bước 1 phải trả `skipped: 8, uploaded: 0, attached: 0`.
