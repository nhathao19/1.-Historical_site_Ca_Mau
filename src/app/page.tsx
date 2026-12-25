import { Suspense } from "react";
import { Shell } from "@/modules/learning/shell";
import { Explorer } from "@/modules/learning/explorer";

export const metadata = { title: "Bản đồ di tích | Bảo tàng số Cà Mau" };

export default function HomePage() {
  return (
    <Shell>
      {/* Page Intro Strip */}
      <div className="intro flex flex-col md:flex-row md:items-end justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-secondary uppercase tracking-wider">
            Không gian địa lý văn hóa
          </span>
          <h1 className="font-display text-display-md-mobile md:text-display-md text-primary text-balance">
            Khám phá di sản Cà Mau
          </h1>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant max-w-md text-pretty">
          Chọn xã, phường trên bản đồ địa giới hoặc từ danh sách bên trái để xem danh sách di tích văn hóa – giáo dục truyền thống.
        </p>
      </div>

      <Suspense
        fallback={
          <p role="status" className="font-body text-body-md text-on-surface-variant py-gutter-lg">
            Đang tải bản đồ…
          </p>
        }
      >
        <Explorer />
      </Suspense>
    </Shell>
  );
}
