import { Suspense } from "react";
import { HeritageCollections } from "@/modules/learning/heritage-collections";
import { Shell } from "@/modules/learning/shell";

export const metadata = { title: "Bộ sưu tập di tích | Giáo dục truyền thống Cà Mau" };

export default function HeritageCollectionsPage() {
  return (
    <Shell collections>
      <div className="intro">
        <div>
          <h1>Bộ sưu tập <em>di tích</em></h1>
          <p>
            Duyệt các di tích lịch sử, văn hóa và kiến trúc đã xác minh theo địa phương, cấp xếp hạng và chủ đề.
          </p>
        </div>
      </div>
      <Suspense fallback={<p role="status">Đang tải bộ sưu tập di tích…</p>}>
        <HeritageCollections />
      </Suspense>
    </Shell>
  );
}
