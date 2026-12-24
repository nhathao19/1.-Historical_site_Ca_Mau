# A-03 · Mô hình dữ liệu và nạp địa giới Cà Mau

**24/12/2026 · Đạt kiểm thử tại checkout dev. Chờ đóng gói GeoJSON trước khi nghiệm thu Git.**

Nhánh `feature/a-03-data-model-commune-import` tách từ `origin/main` tại `b75bfc6`. PM có thể xem [hướng dẫn tái hiện](README.md), [schema](prisma/schema.prisma), [SQL](prisma/migrations/20261224000100_initial_schema/migration.sql) và [manifest](public/geo/manifest.json). Biên bản cũ được lưu trong commit `d63281a`.

## Checklist và bằng chứng thực chạy

| Tiêu chí | Kết quả tại máy dev |
|---|---|
| Branch và tài sản đầu vào | Đạt. Bốn tệp trước và sau switch có SHA-256 giống nhau. Manifest sau đó được bổ sung ngày tải, provenance, số byte và nguồn đối chiếu. |
| Phiên bản | Đạt cục bộ với Node 26.15.1, npm 11.21.3, Prisma CLI/client/adapter-pg 7.10.1, pg 8.23.1, PostgreSQL 19.0. |
| Lockfile | npm ci thành công, 556 gói. npm ls xác nhận các gói Prisma đồng phiên bản. TypeScript dùng alias @typescript/typescript6 6.0.2, compiler báo 6.0.3. |
| Schema | prisma validate, generate và truy vấn Prisma chỉ đọc đạt trước migration. Kiểm tra lại generate sau npm ci thành công. |
| Migration | 20261224000100_initial_schema áp dụng thành công vào ca_mau_a03_dev ban đầu trống. migrate status báo cập nhật đầy đủ. migrate diff so với schema không thấy sai khác. |
| Catalog DB | Đã đọc information_schema, pg_constraint, pg_indexes và pg_enum. Sáu bảng nghiệp vụ có đúng kiểu, giới hạn độ dài, nullable, default. Đủ 6 PK, 4 FK, 7 unique index ngoài PK, 3 index tra cứu, 4 CHECK, 2 enum. UUID và updatedAt do Prisma cấp. |
| Quan hệ | Site → Commune RESTRICT. AdminSession → Admin, SiteMilestone và SiteMedia → Site CASCADE khi xóa vật lý. Unique (siteId, sortOrder) phục vụ truy vấn đúng thứ tự. CHECK bảo vệ singleton primary và các giá trị sortOrder, displayOrder, sizeBytes không âm. |
| Snapshot | Đạt 64/64 mã và tên theo CSV PM. Đủ 55 xã, 9 phường, 59 Polygon, 5 MultiPolygon, 88 phần. Đã kiểm tra số điểm từng địa bàn, chiều vòng, vòng khép kín, không có điểm lặp liền kề, khoảng tọa độ WGS84 kinh độ/vĩ độ theo hồ sơ PM. |
| Kiểm tra trước ghi | 12/12 bài Vitest đơn vị đạt, gồm checksum, phiên bản, mã thiếu/trùng/ngoài phạm vi, sai tên/kiểu, mất đảo, đảo chiều, điểm lặp, phiên bản DB lạ và xung đột slug. |
| Import | 2/2 bài tích hợp PostgreSQL đạt. DB ban đầu trống. Tạo 64 Commune, thêm Site mẫu, nạp lại còn 64. Lượt chạy lại với dữ liệu có sẵn ghi nhận 64 → 64 → 64. Giữ 64/64 UUID và slug, Site.communeId trỏ đúng 32248. Phiên bản cuối bỏ qua hàng không đổi, giữ cả updatedAt. |
| Rollback | Bài thử dùng Prisma extension mô phỏng dữ liệu đọc cũ và ném lỗi tại upsert thứ ba sau hai ghi thật trong transaction. Đối chiếu toàn bộ 64 dòng trước/sau bằng nhau. |
| Đối soát sau chạy | communes:import và communes:verify đạt. 64 active, 64 mã, UUID và slug riêng biệt, cùng version. Chỉ dọn Site do test tạo. 0 Site, 0 Admin. Shadow vẫn 0 bảng, không reset. |
| MapLibre GL JS 6.23.1 | Playwright 6/6 đạt với Edge headless, 1280×800 và 390×844 mô phỏng chạm. Chọn Phường Bạc Liêu 31825, đất liền và một đảo của Xã Đất Mũi 32248. Hai phần trả về cùng UUID. Có trạng thái trống, chặn khi mất GeoJSON hoặc sai version, ghi công và liên kết CC BY 4.0/MIT. Không yêu cầu mạng ngoài khi tải bản đồ. |
| Chất lượng | ESLint, tsc --noEmit và next build đều exit 0. Next.js chỉ liệt kê / và /_not-found. Máy chủ kiểm tra nằm ngoài App Router. |
| Git | Commit cục bộ theo nhóm. Còn một GeoJSON chưa được theo dõi do bộ duyệt tự động chặn commit. Bản checkout mới sẽ thiếu asset này. Chưa push, tạo PR, merge hay deploy. |

## Bằng chứng bản đồ

| Môi trường | Toàn tỉnh | Phường Bạc Liêu | Đất Mũi trên đất liền | Phần đảo |
|---|---|---|---|---|
| Desktop | [Ảnh](docs/a03/desktop-overview.png) | [Ảnh](docs/a03/desktop-ward.png) | [Ảnh](docs/a03/desktop-land.png) | [Ảnh](docs/a03/desktop-island.png) |
| Cảm ứng mô phỏng | [Ảnh](docs/a03/mobile-overview.png) | [Ảnh](docs/a03/mobile-ward.png) | [Ảnh](docs/a03/mobile-land.png) | [Ảnh](docs/a03/mobile-island.png) |

## Dữ liệu và quy tắc vận hành

- [Nguồn tinhthanhpho.com](https://tinhthanhpho.com/data/wards-96.geojson) bản 2026.10.8 có SHA-256 `13d95d5d63366ac6d527adcbe2b681255b608a772df5d93eda8fecabaec8c2b1`.
- Bản `ca-mau-2026.10.8-v1` nặng 1.351.486 byte có SHA-256 `94387c3e833a9eec2193f5c60c3824597e891b276502c26a958a3880891a374a`. PM đã nghiệm thu so sánh tọa độ 88/88 phần sau khi đổi chiều vòng ngoài và bỏ đúng 4 lần lặp. A-03 kiểm tra lại đúng byte bằng SHA-256. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) và [MIT](public/geo/LICENSE-thanglequoc.txt).
- [CSV PM](data/references/doi-chieu-64-don-vi.csv) có SHA-256 `e0a22c7c2093a4367f30e3aab5bb96d54d941a27b8fcefe3bc94a9b3f2a69965`. .gitattributes giữ nguyên byte CSV, MIT và GeoJSON khi checkout.
- [Importer](src/modules/communes/commune-import.ts) kiểm tra toàn bộ snapshot rồi dùng transaction Serializable. Chặn mã, tỉnh hoặc phiên bản lạ trước ghi. Upsert theo sourceCode. Slug mới có tiền tố xa-/phuong-, thêm hậu tố mã khi trùng và báo lỗi nếu vẫn trùng. Giữ nguyên slug cũ. Không lưu polygon trong DB.
- Đã sửa lỗi worker MapLibre có query phiên bản và lỗi TypeScript khi kiểm tra số mã còn lại. npm cảnh báo về allowScripts cho Prisma, engines, esbuild và vòng đời ESLint 9. Các công cụ đã chạy thành công trên máy này.

## Việc PM và SA cần rà soát

1. Hoàn tất bước đóng gói asset sau khi xử lý cảnh báo bảo mật cục bộ. Giữ nguyên byte đã duyệt. Kiểm tra lại SHA-256 ở checkout mới trước khi mở PR. Xem thay đổi bằng `git diff --stat origin/main...HEAD` và `git status --short`.
2. Kết quả local chưa xác nhận hỗ trợ production cho Node 26 và PostgreSQL 19. Cần đánh giá môi trường đích theo [yêu cầu Prisma 7](https://www.prisma.io/docs/orm/v7/reference/system-requirements) và [ma trận database](https://www.prisma.io/docs/orm/v7/reference/supported-databases).
3. Bài trình duyệt dùng WebGL phần mềm và cảm ứng mô phỏng. Chưa đo hiệu năng trên điện thoại vật lý hoặc thao tác từng đảo. Đăng nhập A-04, giao diện A-06 và API nghiệp vụ nằm ngoài đợt này.
