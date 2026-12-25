import { Suspense } from "react";
import { Shell } from "@/modules/learning/shell";
import { SiteSearch } from "@/modules/learning/site-search";

export const metadata = { title: "Tìm di tích | Bảo tàng số Cà Mau" };

export default function SearchPage() {
  return (
    <Shell search>
      <Suspense
        fallback={
          <p role="status" className="font-body text-body-md text-on-surface-variant py-gutter-lg">
            Đang tải trang tìm kiếm…
          </p>
        }
      >
        <SiteSearch />
      </Suspense>
    </Shell>
  );
}
