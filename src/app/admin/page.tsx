import { Traditions } from "./traditions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/modules/auth/runtime";
import { AuthForm } from "./auth-form";
import { Dashboard } from "./dashboard";
import "./dashboard.css";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await currentAdmin();
  if (!session) redirect("/admin/login");
  const traditions = (await searchParams).tab === "traditions";
  return <div className="office">
    <a className="jump" href="#workspace">Đến nội dung</a>
    <header><div className="wrap">
      <div className="identity">
        <svg width="37" height="38" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <circle cx="22" cy="14" r="9" fill="#f4c44d"/>
          <path d="M3 17q10 0 19 6 9-6 19-6v21H3z" fill="#075aa8"/>
          <path stroke="white" strokeWidth="2.6" strokeLinecap="round" d="M4 20q10 0 18 6 8-6 18-6M4 26q10 0 18 6 8-6 18-6M4 32q10 0 18 6 8-6 18-6"/>
        </svg>
        <span>Di tích lịch sử Cà Mau</span><h1>Quản trị</h1>
      </div>
      <Link href="/" target="_blank" rel="noopener noreferrer">Xem trang công khai ↗</Link>
      <AuthForm operation="logout" expiresAt={session.expiresAt.getTime()} />
    </div></header>
    <div className="wrap officeLayout">
      <nav aria-label="Điều hướng quản trị" className="officeNav">
        {traditions ? <Link href="/admin">Quản lý di tích</Link> :
          <span aria-current="page">Quản lý di tích</span>}
        {traditions ? <span aria-current="page">Chuyên đề truyền thống</span> :
          <Link href="/admin?tab=traditions">Chuyên đề truyền thống</Link>}
      </nav>
      <main id="workspace">{traditions ? <Traditions/> : <Dashboard/>}</main>
    </div>
  </div>;
}
