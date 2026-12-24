import { redirect } from "next/navigation";
import { currentAdmin } from "@/modules/auth/runtime";
import { AuthForm } from "./auth-form";

export default async function AdminPage() {
  const session = await currentAdmin();
  if (!session) redirect("/admin/login");
  return <>
    <h1>Quản trị</h1>
    <p>Đã đăng nhập với tài khoản <strong>{session.admin.username}</strong>.</p>
    <AuthForm operation="logout" expiresAt={session.expiresAt.getTime()} />
  </>;
}
