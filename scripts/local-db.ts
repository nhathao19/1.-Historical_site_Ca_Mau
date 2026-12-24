import { config } from "dotenv";

config({ quiet: true });

export function localUrl() {
  let url: URL;
  try {
    url = new URL(process.env.DATABASE_URL ?? "");
  } catch {
    throw new Error("DATABASE_URL không hợp lệ");
  }
  if (process.env.NODE_ENV === "production" ||
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      url.host !== "127.0.0.1:5432" || url.username !== "ca_mau_dev" ||
      !url.password || url.pathname !== "/ca_mau_a03_dev" || url.search || url.hash) {
    throw new Error("Chỉ cho phép PostgreSQL cục bộ ca_mau_a03_dev");
  }
  return url.toString();
}
