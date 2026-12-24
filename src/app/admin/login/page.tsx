import { redirect } from "next/navigation";
import { currentAdmin } from "@/modules/auth/runtime";
import { AuthForm } from "../auth-form";

export default async function LoginPage() {
  if (await currentAdmin()) redirect("/admin");
  return <>
    <h1>Đăng nhập</h1>
    <p>Dành cho quản trị viên hệ thống.</p>
    <AuthForm operation="login" />
  </>;
}
