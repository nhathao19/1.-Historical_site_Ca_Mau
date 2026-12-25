import { ThemeToggle } from "@/modules/learning/theme-toggle";
import Link from "next/link";
import { MuseumMark } from "../museum";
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
          <MuseumMark/>
          <span>Bảo tàng số <b>Cà Mau</b></span>
        </div>
        <div className={styles.credentials}>
          <header className={styles.loginHeader}>
            <span className={styles.kicker}>Không gian biên tập</span>
            <ThemeToggle/>
          </header>
          <h1>Đăng nhập</h1>
          <p>Dành cho quản trị viên hệ thống.</p>
          <AuthForm operation="login" />
          <Link className={styles.back} href="/">← &nbsp;Về trang chủ</Link>
        </div>
      </div>
    </main>
  );
}
