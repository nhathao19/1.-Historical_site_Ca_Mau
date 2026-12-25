import { ThemeToggle } from "@/modules/learning/theme-toggle";
import { Traditions } from "./traditions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/modules/auth/runtime";
import { AuthForm } from "./auth-form";
import { Dashboard } from "./dashboard";
import { MuseumMark, OfficeIcon } from "./museum";
import "./dashboard.css";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await currentAdmin();
  if (!session) redirect("/admin/login");
  const traditions = (await searchParams).tab === "traditions";
  return <div className="office">
    <a className="jump" href="#workspace">Đến nội dung</a>
    <aside className="officeRail">
      <header className="identity">
        <MuseumMark/>
        <div>Biên tập Bảo tàng<small>Quản trị nội bộ</small></div>
        <div className="officeTheme"><ThemeToggle/></div>
      </header>
      <nav aria-label="Điều hướng quản trị" className="officeNav">
        <a className="overviewJump" href="#overview"><OfficeIcon name="overview"/>Tổng quan</a>
        {traditions ? <Link href="/admin"><OfficeIcon name="sites"/>Quản lý di tích</Link> :
          <span aria-current="page"><OfficeIcon name="sites"/>Quản lý di tích</span>}
        {traditions ? <span aria-current="page"><OfficeIcon name="article"/>Chuyên đề truyền thống</span> :
          <Link href="/admin?tab=traditions"><OfficeIcon name="article"/>Chuyên đề truyền thống</Link>}
        <a className="mediaJump" href="#media"><OfficeIcon name="media"/>Ảnh và video</a>
      </nav>
      <div className="railFoot">
        <p>Không mở đăng ký công khai. Dành riêng cho ban biên tập.</p>
        <Link href="/" target="_blank" rel="noopener noreferrer">← Xem trang công khai ↗</Link>
        <AuthForm operation="logout" expiresAt={session.expiresAt.getTime()} />
      </div>
    </aside>
    <main id="workspace" tabIndex={-1}>{traditions ? <Traditions/> : <Dashboard/>}</main>
  </div>;
}
