import { Suspense } from "react";
import { PresentationMode } from "@/modules/learning/presentation-mode";
import { Shell } from "@/modules/learning/shell";
import styles from "@/modules/learning/presentation-mode.module.css";

export const metadata = { title: "Chế độ trình chiếu | Bảo tàng số Cà Mau" };

export default function PresentationPage() {
  return (
    <Shell presentation>
      <Suspense
        fallback={
          <>
            <section className={styles.selectorHero} aria-label="Giới thiệu chế độ trình chiếu">
              <div className={styles.heroBadgeRow}>
                <span className={styles.heroBadge}>Trình chiếu 16:9</span>
                <span className={styles.heroSubLabel}>Bảo tàng số Cà Mau</span>
              </div>
              <h1 className={styles.heroTitle}>Chế độ trình chiếu di sản</h1>
              <p className={styles.heroLead}>
                Trình chiếu lần lượt các hồ sơ di tích công khai trên màn hình lớn hoặc máy chiếu.
              </p>
            </section>
            <p role="status" className={styles.statusText}>Đang tải dữ liệu trình chiếu…</p>
          </>
        }
      >
        <PresentationMode />
      </Suspense>
    </Shell>
  );
}
