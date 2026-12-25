# A-12.5.1 · Nhập nội dung giáo dục đã duyệt vào demo local

Tài liệu này hướng dẫn quy trình chạy `scripts/editorial/local-apply.ts` để nhập **nội dung văn bản** (6 bài di tích mới, 3 bài bổ sung, 1 chuyên đề `llvt-ca-mau`). **8 ảnh sẽ được xử lý ở phase media riêng tiếp theo.**

## Phạm vi và chốt an toàn

- Đích cố định: `127.0.0.1:5432`, DB `ca_mau_a03_dev`, role/owner `ca_mau_dev`, schema `public`. Từ chối `NODE_ENV=production` và không cho phép truyền `--target`/`--db`.
- Plan hash đã duyệt: `1b2e0379421286d8c25d90e9e7ca8f3dcc54dc6e1ede2c02314eb26711b430e6` (dùng đúng 5 tệp input đã pin trong `scripts/editorial/expansion.ts`).
- `scripts/editorial/rehearse.ts` giữ nguyên guard test-only `ca_mau_a04_test`.
- Không tự migrate, không tự restore, không đọc/nhập nội dung 896, hồ sơ thật, vị trí/hoạt động đơn vị hoặc file pack khác.
- Không sửa `historicalProfiles` (hồ sơ lãnh đạo), giữ nguyên ID của 3 bài cũ, mốc cũ và media IDs đã gắn.
- Tuyệt đối không commit backup manifest, dump hoặc media snapshot vào Git.

## Điều kiện tiên quyết (DUKE tự thực hiện)

1. Áp dụng 2 migration còn thiếu trên `ca_mau_a03_dev`:
   - `20261225000200_traditions`
   - `20261225000300_historical_profiles`
2. Tạo bản sao lưu local gồm `backup-manifest.json`, tệp dump và thư mục media snapshot (cùng thư mục gốc, không symlink, không path traversal, mtime tươi trong vòng 24 giờ):
   ```json
   {
     "database": "ca_mau_a03_dev",
     "dump": {
       "file": "db.dump",
       "bytes": 123456,
       "sha256": "<64-hex>",
       "archiveListVerified": true
     },
     "media": {
       "path": "media",
       "stableSnapshotVerified": true,
       "files": [
         { "file": "sample.jpg", "size": 789, "sha256": "<64-hex>" }
       ]
     }
   }
   ```

## Quy trình chạy

### 1. Dry-run (mặc định, chỉ đọc)

```powershell
node --require tsx/cjs scripts/editorial/local-apply.ts --review "<thư mục bản duyệt>"
```

Kiểm tra kết quả dự kiến: `created: 6, supplemented: 3, editions: 1, skipped: 0`, không ghi dữ liệu. Có thể truyền thêm `--backup-manifest "<đường dẫn>"` để kiểm trước manifest.

### 2. Apply (chỉ khi đã duyệt và có backup hợp lệ)

```powershell
node --require tsx/cjs scripts/editorial/local-apply.ts `
  --review "<thư mục bản duyệt>" `
  --apply `
  --plan-hash 1b2e0379421286d8c25d90e9e7ca8f3dcc54dc6e1ede2c02314eb26711b430e6 `
  --backup-manifest "<đường dẫn backup-manifest.json>" `
  --confirm-local-apply ca_mau_a03_dev
```

Script xác minh backup manifest trước khi mở DB, chạy trong một transaction `Serializable`, kiểm tra guard + migration prerequisites, áp dụng nội dung và tự kiểm tra idempotent (`skipped: 10`) ngay trước khi commit.

### 3. Đối chiếu sau khi áp dụng

- Chạy lại lệnh dry-run bước 1: phải trả `{ created: 0, supplemented: 0, editions: 0, skipped: 10 }`.
- Kiểm tra 3 bài cũ giữ nguyên ID bài, ID mốc cũ và media placements.
- Phase tiếp theo (tách riêng): upload và gắn 8 ảnh đã duyệt theo manifest media.
