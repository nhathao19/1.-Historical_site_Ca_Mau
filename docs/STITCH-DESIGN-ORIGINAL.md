---
name: "Bảo tàng số Cà Mau"
description: "Hệ thống thiết kế triển lãm văn hóa hiện đại, trang trọng và trẻ trung cho Bảo tàng số Cà Mau – Giáo dục truyền thống."
---

## Overview

**Bảo tàng số Cà Mau – Giáo dục truyền thống** là không gian triển lãm văn hóa số dành cho đoàn viên, thanh niên và người học. Ngôn ngữ thiết kế lấy cảm hứng từ **triển lãm văn hóa hiện đại**: trang trọng như một bảo tàng lưu trữ di sản nhưng mạch lạc, gần gũi và dễ tiếp cận với thế hệ trẻ.

- **Không khí thị giác:** Nền giấy ngà ấm (`#FAF7F0`) kết hợp xanh navy trầm (`#12365B`) và xanh dương thanh niên (`#1466B8`), điểm xuyết vàng ấm (`#D7A23A`) và đỏ son (`#C32635`).
- **Nhịp điệu bố cục:** Nhiều khoảng thở, ảnh kiến trúc/cảnh quan lớn, đường kẻ mảnh `1px` phân tách rõ ràng, texture giấy rất nhẹ.
- **Độ rõ nét:** Tối ưu cho cả màn hình desktop 1440px, trình chiếu máy chiếu hội trường và thiết bị di động 390px.

## Colors

Bảng màu giữ nguyên sắc độ thương hiệu truyền thống kết hợp thanh niên, đảm bảo độ tương phản WCAG AA trên nền sáng:

- **Primary (`#12365B`):** Xanh navy bảo tàng — dùng cho tiêu đề chính, thanh điều hướng trọng tâm, khung chữ trang trọng.
- **Secondary (`#1466B8`):** Xanh dương thanh niên — dùng cho liên kết, nút hành động chính, trạng thái đang chọn.
- **Tertiary (`#D7A23A`):** Vàng ấm — dùng cho thẻ cấp xếp hạng, điểm nhấn timeline và biểu tượng di tích.
- **Accent (`#C32635`):** Đỏ son — dùng tiết chế cho nhãn nổi bật, mốc lịch sử quan trọng và trạng thái cảnh báo/xóa.
- **Surface (`#FAF7F0`):** Trắng ngà giấy bảo tàng — nền chủ đạo tạo cảm giác ấm áp, giảm chói khi đọc bài viết dài hoặc chiếu máy chiếu.

```yaml
colors:
  primary: "#12365B"
  on-primary: "#FFFFFF"
  primary-container: "#EAF1FF"
  on-primary-container: "#0B3156"
  secondary: "#1466B8"
  on-secondary: "#FFFFFF"
  secondary-container: "#D5E3FF"
  on-secondary-container: "#00315F"
  tertiary: "#D7A23A"
  on-tertiary: "#1C1C18"
  tertiary-container: "#FFEED8"
  on-tertiary-container: "#422D00"
  accent: "#C32635"
  on-accent: "#FFFFFF"
  surface: "#FAF7F0"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F3F0EA"
  surface-container: "#EBE8E1"
  surface-container-high: "#E5E2DB"
  on-surface: "#1C1C18"
  on-surface-variant: "#43474E"
  outline: "#73777F"
  outline-variant: "#C9C6C0"
  success: "#1B6E3A"
  on-success: "#FFFFFF"
  warning: "#9C6F00"
  on-warning: "#060606"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
```

## Typography

Hệ thống chữ kết hợp **Noto Serif** cho tiêu đề (mang nét trang trọng, học thuật, hỗ trợ đầy đủ dấu tiếng Việt) và **Be Vietnam Pro** cho văn bản nội dung và giao diện (tối ưu dấu thanh tiếng Việt ở cỡ chữ nhỏ và trên máy chiếu). **Source Code Pro** dùng cho mã lưu trữ hoặc số liệu dạng bảng.

```yaml
typography:
  display-lg:
    fontFamily: "Noto Serif"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 58px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Noto Serif"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  display-md:
    fontFamily: "Noto Serif"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.25px
  display-md-mobile:
    fontFamily: "Noto Serif"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.2px
  headline-lg:
    fontFamily: "Noto Serif"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.15px
  headline-md:
    fontFamily: "Noto Serif"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Noto Serif"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.2px
```

## Layout & Spacing

Bố cục sử dụng lưới **12 cột** trên desktop (khung tối đa `1440px`, vùng nội dung chuẩn `1280px` với lề hai bên thoáng) và thu gọn thành **1 cột** trên màn hình `390px`. Nhịp khoảng cách dựa trên bội số `4px` / `8px`, tách biệt rõ khoảng cách bên trong thành phần và khoảng cách giữa các phân khu triển lãm.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  section-lg: 64px
  page-margin: 24px
```

## Elevation & Depth

Phong cách **phẳng kiểu ấn phẩm triển lãm**: phân tầng chủ yếu bằng sắc độ giấy (`#FAF7F0` → `#FFFFFF` → `#F3F0EA`) và đường kẻ mảnh `1px` (`outline-variant`). Thẻ tương tác chỉ nổi nhẹ `2px` khi hover với bóng rất dịu. Không dùng glassmorphism (`backdrop-blur`), không dùng bóng đổ nặng hay viền phát sáng.

## Shapes

Hình khối sắc nét, tiết chế bo tròn để giữ vẻ trang trọng của kiến trúc và ấn phẩm bảo tàng.

```yaml
rounded:
  sm: 2px
  DEFAULT: 4px
  md: 6px
  lg: 8px
  full: 9999px
```

## Motion & Micro-interaction

Chuyển động mượt, kín đáo (`180ms–250ms`), chỉ tác động lên `transform` và `opacity`. Ảnh thẻ di tích zoom nhẹ (`scale(1.03)`) khi hover; thẻ nổi `2px`; các mốc timeline xuất hiện êm khi cuộn. Tôn trọng `prefers-reduced-motion: reduce`, không có animation lặp liên tục.

```yaml
motion:
  state-change:
    duration: 180ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  image-zoom:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Giọng văn:** Chuẩn mực, trang trọng, giàu tính giáo dục truyền thống nhưng sáng rõ cho đoàn viên, thanh niên và học sinh.
- **Tiếng Việt có dấu:** Toàn bộ nhãn, nút, bộ lọc, breadcrumb và chú thích đều dùng tiếng Việt có dấu đầy đủ.
- **Tính trung thực nội dung mẫu:** Không bịa đặt năm lịch sử, mốc sự kiện, nguồn tư liệu hay tọa độ/địa điểm quân sự. Các phần nội dung bài viết và thẻ mẫu ghi rõ nhãn `"Nội dung minh họa"` hoặc `"Dữ liệu mẫu"`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

## Do's and Don'ts

- **Nên:** Giữ nhiều khoảng thở, dùng đường kẻ mảnh `1px`, ảnh lớn tỷ lệ đẹp, tương phản rõ cho máy chiếu, nút hành động bằng động từ rõ ràng (`Xem bài viết`, `Khám phá bản đồ`, `Thêm di tích`).
- **Không nên:** Không dùng gradient neon, không dùng glassmorphism/blur, không bo tròn quá mức kiểu ứng dụng tiêu dùng, không tạo giao diện dashboard SaaS chung chung cho trang Admin, không dùng ảnh giả làm tư liệu lịch sử thật, không phụ thuộc dịch vụ bản đồ hay API bên ngoài.
