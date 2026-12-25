import { Suspense } from "react";
import { Shell } from "@/modules/learning/shell";
import { SiteSearch } from "@/modules/learning/site-search";

export const metadata = { title: "Tìm di tích | Giáo dục truyền thống Cà Mau" };

export default function SearchPage() {
  return (
    <Shell search>
      <div className="intro searchHero">
        <div>
          <p className="heroEyebrow">Tra cứu toàn tỉnh · Bảo tàng số Cà Mau</p>
          <h1>Tìm <em>di tích</em></h1>
          <p>Tra cứu các di tích đã công khai trên toàn tỉnh Cà Mau mà không cần biết trước xã, phường.</p>
        </div>
        <div className="heroPattern" aria-hidden="true" />
      </div>
      <Suspense fallback={<p role="status">Đang tải trang tìm kiếm…</p>}>
        <SiteSearch />
      </Suspense>
    </Shell>
  );
}
