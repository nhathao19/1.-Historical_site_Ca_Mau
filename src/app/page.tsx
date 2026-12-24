import { Suspense } from "react";
import { Shell, Landscape } from "@/modules/learning/shell";
import { Explorer } from "@/modules/learning/explorer";

export const metadata = { title: "Bản đồ di tích | Giáo dục truyền thống Cà Mau" };

export default function HomePage() {
  return <Shell>
    <div className="intro">
      <div>
        <h1>Khám phá di tích <em>Cà Mau</em></h1>
        <p>Chọn một xã, phường trên bản đồ hoặc trong danh sách để tìm hiểu di tích.</p>
      </div>
      <Landscape/>
    </div>
    <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}><Explorer/></Suspense>
  </Shell>;
}
