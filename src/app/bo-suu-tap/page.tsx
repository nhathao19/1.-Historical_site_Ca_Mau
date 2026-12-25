import { Suspense } from "react";
import { HeritageCollections } from "@/modules/learning/heritage-collections";
import { Shell } from "@/modules/learning/shell";
import styles from "@/modules/learning/heritage-collections.module.css";

export const metadata = { title: "Bộ sưu tập di tích | Bảo tàng số Cà Mau" };

export default function HeritageCollectionsPage() {
  return (
    <Shell collections>
      <Suspense
        fallback={
          <>
            <section
              className={`intro collectionHero ${styles.heroSection}`}
              aria-label="Giới thiệu bộ sưu tập"
            >
              <div className={`collectionHeroCopy ${styles.heroCopy}`}>
                <div className={styles.heroBadgeRow}>
                  <span className={styles.heroBadge}>Tư liệu số hóa</span>
                  <span className={styles.heroSubLabel}>Bảo tàng số Cà Mau</span>
                </div>
                <h1 className={styles.heroTitle}>Bộ sưu tập Di sản &amp; Kiến trúc Văn hóa</h1>
                <p className={styles.heroLead}>
                  Tuyển chọn các di tích lịch sử, văn hóa và kiến trúc đã xác minh theo địa phương, cấp xếp hạng và chủ đề phục vụ học tập truyền thống.
                </p>
              </div>
              <div className={styles.heroVisual}>
                <div className={`heroPattern ${styles.heroPatternFrame}`} aria-hidden="true" />
              </div>
            </section>
            <p role="status" className={styles.statusText}>Đang tải bộ sưu tập di tích…</p>
          </>
        }
      >
        <HeritageCollections />
      </Suspense>
    </Shell>
  );
}
