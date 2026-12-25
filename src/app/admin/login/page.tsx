import Link from "next/link";
import styles from "../admin.module.css";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/modules/auth/runtime";
import { AuthForm } from "../auth-form";

export default async function LoginPage() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <main className={styles.shell}>
      <div className={styles.panel}>
        <div className={styles.brand}>
          <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
            <rect x="1" y="1" width="46" height="46" rx="23" />
            <path d="M8 29h32M11 33h26M16 37h16M10 24Q24 17 24 9Q24 17 38 24ZM16 24v5m16-5v5m-11-5v5m6-5v5" />
          </svg>
          <span>Di tích lịch sử <b>Cà Mau</b></span>
        </div>
        <div className={styles.credentials}>
          <h1>Đăng nhập</h1>
          <p>Dành cho quản trị viên hệ thống.</p>
          <AuthForm operation="login" />
          <Link className={styles.back} href="/">← &nbsp;Về trang chủ</Link>
        </div>
      </div>
    </main>
  );
}
