"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./admin.module.css";
import {
  allowLogoutNavigation,
  confirmManualLogout,
  isLogoutPending,
  resetLogoutNavigation,
  setLogoutPending,
} from "./logout-guard";

export function AuthForm({ operation, expiresAt }: { operation: "login" | "logout"; expiresAt?: number }) {
  const login = operation === "login";
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setTimeout(() => window.location.replace("/admin/login"), Math.max(0, expiresAt - Date.now()));
    function refresh(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", refresh);
    return () => { window.clearTimeout(timer); window.removeEventListener("pageshow", refresh); };
  }, [expiresAt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || submittingRef.current) return;
    if (!login) {
      if (isLogoutPending()) return;
      const decision = confirmManualLogout(message => window.confirm(message));
      if (!decision.allowed) {
        if (decision.message) setError(decision.message);
        return;
      }
      resetLogoutNavigation();
      setLogoutPending(true);
    }
    submittingRef.current = true;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/auth/" + operation, {
        method: "POST", cache: "no-store", redirect: "error",
        headers: { "Content-Type": "application/json", "X-Admin-Request": "1" },
        body: JSON.stringify(login ? { username: form.get("username"), password: form.get("password") } : {}),
      });
      if (response.status === (login ? 200 : 204)) {
        if (!login) allowLogoutNavigation();
        window.location.replace(login ? "/admin" : "/admin/login");
        return;
      }
      const { error } = await response.json();
      const retry = Number(response.headers.get("Retry-After"));
      setError(error.message + (retry ? " Thử lại sau " + retry + " giây." : ""));
    } catch { setError("Không thể kết nối. Vui lòng thử lại."); }
    if (!login) {
      resetLogoutNavigation();
      setLogoutPending(false);
    }
    submittingRef.current = false;
    setBusy(false);
  }

  return (
    <form method="post" onSubmit={submit} aria-busy={busy}>
      {login && <>
        <label htmlFor="username">Tên đăng nhập</label>
        <input id="username" name="username" autoComplete="username" autoCapitalize="none" required />
        <label htmlFor="password">Mật khẩu</label>
        <div className={styles.secret}>
          <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required />
          <button type="button" aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            onClick={() => setVisible(!visible)}>{visible ? "Ẩn" : "Hiện"}</button>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <button className={styles.submit} type="submit" disabled={busy}>
        {busy ? "Đang xử lý…" : login ? "Đăng nhập" : "Đăng xuất"}
        {!busy && <span aria-hidden="true">→</span>}
      </button>
    </form>
  );
}
