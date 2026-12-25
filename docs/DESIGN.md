# Bảo tàng số Cà Mau — Design System & Style Guide (A-15.1)

Tài liệu tóm tắt hệ thống thiết kế (design tokens, kiểu chữ, chuyển động, giảm chuyển động, và quy tắc responsive) áp dụng cho **Shell dùng chung**, trang **Bản đồ di tích** (`/`) và trang **Bộ sưu tập di tích** (`/bo-suu-tap`).

> Phạm vi: Chỉ tham chiếu ngôn ngữ thị giác đã duyệt theo Stitch; không sử dụng HTML mock, ảnh AI, font/CDN từ xa hay dữ liệu mẫu. Các trang đọc bài (`/di-tich/[slug]`), tìm kiếm (`/tim-kiem`), truyền thống (`/truyen-thong`), và quản trị (`/admin`) sẽ được nâng cấp ở các bước tiếp theo.

## 1. Bảng màu (Color Tokens)

Khai báo cục bộ trong phạm vi `.learn` tại `src/modules/learning/learning.css`:

| Token | Giá trị | Vai trò |
| --- | --- | --- |
| `--canvas` | `#FAF7F0` | Nền trắng ngà toàn trang |
| `--paper` | `#FFFFFF` | Nền panel, thẻ di tích, vùng nhập liệu |
| `--surface-soft` | `#F3EFE6` | Nền phụ cho thanh điều khiển, placeholder tinh tế |
| `--navy` / `--ink` | `#12365B` | Thanh header, tiêu đề chính, chữ trên nền vàng |
| `--primary` | `#1466B8` | Xanh thanh niên — đường nhấn, liên kết, nút chính, viền focus |
| `--gold` | `#D7A23A` | Nhấn vàng (dùng chữ `#12365B` để đảm bảo độ tương phản) |
| `--accent` | `#C32635` | Đỏ nhấn biên tập cho từ khóa nổi bật và chỉ dấu quan trọng |
| `--text` | `#1C1C18` | Màu chữ nội dung chính |
| `--text-muted` | `#4A4A43` | Chữ phụ, chú thích, nhãn phụ |
| `--line` | `#C9C6C0` | Đường kẻ `1px` phân chia khung/panel |
| `--line-subtle` | `#E2DFD7` | Đường kẻ `1px` phân cách các hàng nội bộ |

## 2. Kiểu chữ (Typography — Offline / Local Only)

Tuyệt đối không tải font từ xa, không dùng Google Fonts hoặc CDN.

- **Heading editorial serif (`--font-serif`)**:
  `"Noto Serif", Georgia, "Times New Roman", serif`
- **Body / UI sans-serif (`--font-sans`)**:
  `"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Arial, sans-serif`
- **Display H1**:
  - Desktop: `48px / 58px` (`font-size: clamp(32px, 3.6vw, 48px)`)
  - Mobile (`<= 620px`): `32px / 40px`
- **Body**:
  - Mobile / tablet: `16px / 26px`
  - Desktop rộng / máy chiếu (`>= 1280px`): `17px / 28px`
- **Đối tượng chính**: học sinh và đoàn viên thanh niên — ưu tiên dễ đọc, tương phản rõ, tiêu đề editorial ngắn gọn.

## 3. Lưới, Khoảng cách & Bo góc (Layout, Spacing, Radius)

- **Container**: 12 cột logic, `max-width: 1400px` (nằm trong dải `1280–1440px`), lề thoáng `width: min(1400px, 94%)`.
- **Spacing scale**: `4px`, `8px`, `16px`, `24px`, `32px`, `48px`, `64px` (`--space-1` → `--space-7`).
- **Radius**: `4px` (`--radius-sm`), `6px` (`--radius-md`), `8px` (`--radius-lg`).
- **Rules**: đường viền `1px solid var(--line)`, hạn chế đổ bóng nặng để giữ tinh thần bảo tàng biên tập.

## 4. Shell dùng chung

- Giữ nguyên tên thương hiệu **Giáo dục truyền thống Cà Mau**, biểu tượng SVG hiện có, skip link (`Đến nội dung`) và 4 route điều hướng (`Bản đồ di tích`, `Tìm di tích`, `Truyền thống`, `Bộ sưu tập`) kèm `aria-current="page"`.
- Header nền navy `#12365B`, đường nhấn đáy xanh thanh niên `#1466B8`, mục active có thanh chỉ báo vàng `#D7A23A` và chữ trắng tương phản cao.

## 5. Trang Bản đồ di tích (`/`)

- Tiêu đề: **Khám phá di sản Cà Mau**.
- Dải intro gọn để ưu tiên hiện diện bản đồ MapLibre và thao tác lọc/chọn xã, phường ngay trong màn hình đầu tiên (desktop và máy chiếu).
- Sidebar giữ nguyên heading, ô tìm kiếm, số lượng, nút **Làm mới dữ liệu**, trạng thái lỗi/thử lại và hiển thị ảnh thật qua component `Photo`.
- Không chỉnh sửa hình học, logic nhãn hoặc dữ liệu MapLibre.

## 6. Trang Bộ sưu tập di tích (`/bo-suu-tap`)

- Hero editorial gọn dùng mẫu trang trí CSS thuần (không dùng ảnh giả).
- Lưới thẻ responsive:
  - Desktop (`>= 1024px`): **3 cột**
  - Tablet (`640px – 1023px`): **2 cột**
  - Mobile (`< 640px`): **1 cột**
- Giữ nguyên bộ lọc API hiện hỗ trợ (`Địa phương`, `Cấp xếp hạng`, `Chủ đề`), nút đặt lại, đồng bộ URL, số lượng, nguồn công khai (`rel="noopener noreferrer"`), liên kết chi tiết, loading/empty/error/retry.
- Khi thiếu ảnh bìa, hiển thị placeholder CSS tinh tế.

## 7. Chuyển động & Giảm chuyển động (Motion & Reduced Motion)

- Chỉ sử dụng chuyển động nhẹ bằng CSS `transform` và `opacity` trong `180–220ms` (`cubic-bezier(0.2, 0.8, 0.2, 1)`):
  - Thẻ di tích khi hover: `transform: translateY(-2px)`
  - Ảnh bìa trong thẻ khi hover: `transform: scale(1.03)`
  - Nút/mục danh sách: phản hồi `background-color`/`border-color`/`transform` ngắn.
- Mọi thành phần tương tác đều có `:focus-visible` rõ ràng cho người dùng bàn phím.
- **Giảm chuyển động (`@media (prefers-reduced-motion: reduce)`)**: tắt hoàn toàn transition/animation và đưa `transform` về `none` để tôn trọng thiết lập hệ thống. Không dùng animation lặp hay WebGL mới.

## 8. Quy tắc Responsive

- **Desktop / Máy chiếu (`>= 1024px`)**: Bản đồ + sidebar cạnh nhau vừa khít màn hình đầu; Bộ sưu tập hiển thị 3 cột.
- **Tablet (`640px – 1023px`)**: Điều hướng và bộ lọc tự xuống dòng gọn; Bộ sưu tập hiển thị 2 cột.
- **Mobile (`390px` và `320px`)**: Không tràn ngang (`scrollWidth <= innerWidth`), các nút và ô nhập đủ chiều cao chạm (`>= 40–46px`), nav tự bọc dòng sạch.
