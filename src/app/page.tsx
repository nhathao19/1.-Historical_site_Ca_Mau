import Link from "next/link";
import { Suspense } from "react";
import { Shell, Landscape } from "@/modules/learning/shell";
import { Explorer } from "@/modules/learning/explorer";

export const metadata = { title: "Bản đồ di tích | Giáo dục truyền thống Cà Mau" };

export default function HomePage() {
  return <Shell>
    <div className="intro">
      <div>
        <h1>Khám phá di sản <em>Cà Mau</em></h1>
        <p>Hành trình về nguồn dành cho học sinh, đoàn viên và thanh niên.</p>
        <p><Link className="action" href="/tim-kiem">Tìm di tích</Link></p>
      </div>
      <Landscape/>
    </div>
    <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}><Explorer/></Suspense>
  </Shell>;
}
