import { Suspense } from "react";
import { HeritageJourneys } from "@/modules/learning/heritage-journeys-view";
import { Shell } from "@/modules/learning/shell";
import styles from "@/modules/learning/heritage-journeys.module.css";

export const metadata = { title: "Hành trình khám phá di sản | Bảo tàng số Cà Mau" };

export default function HeritageJourneysPage() {
  return (
    <Shell journey>
      <Suspense
        fallback={
          <>
            <section className={styles.hero} aria-label="Giới thiệu hành trình khám phá di sản">
              <div className={styles.heroBadgeRow}>
                <span className={styles.heroBadge}>Hành trình học tập ảo</span>
                <span className={styles.heroSubLabel}>Bảo tàng số Cà Mau</span>
              </div>
              <h1 className={styles.heroTitle}>Hành trình khám phá di sản</h1>
              <p className={styles.heroLead}>
                Chuỗi điểm học tập theo chủ đề được chọn lọc từ các di tích lịch sử, văn hóa và kiến trúc công khai đã xác minh.
              </p>
            </section>
            <p role="status" className={styles.statusText}>Đang tải danh sách hành trình…</p>
          </>
        }
      >
        <HeritageJourneys />
      </Suspense>
    </Shell>
  );
}
