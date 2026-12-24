import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createClient } from "../src/server/persistence/prisma";
import { cleanup, provision } from "../src/modules/auth/store";
import { guard, parseCommand, targetUrl } from "./auth-target";

async function hidden(prompt: string) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error();
  const silent = new Writable({ write(_chunk, _encoding, cb) { cb(); } });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
  const controller = new AbortController();
  rl.once("SIGINT", () => controller.abort());
  rl.once("close", () => controller.abort());
  try {
    process.stdout.write(prompt + " (ẩn) ");
    return await rl.question("", { signal: controller.signal });
  } finally {
    rl.close();
    process.stdout.write("\n");
  }
}

async function run() {
  const { action, target, apply } = parseCommand(process.argv.slice(2));
  const db = createClient(targetUrl(target));
  try {
    await guard(db, target);
    console.log(target, action, apply ? "Áp dụng" : "Xem trước");
    if (action === "cleanup") {
      console.log("Số phiên hết hạn hoặc đã thu hồi", await cleanup(db, apply));
      return;
    }
    const exists = await db.admin.count();
    if (exists !== (action === "bootstrap" ? 0 : 1)) throw Error();
    if (!apply) { console.log("Có thể thực hiện. Chưa ghi dữ liệu."); return; }
    const username = await hidden("Tên đăng nhập");
    const pass = await hidden("Mật khẩu mới, 15–128 ký tự");
    if (pass !== await hidden("Nhập lại mật khẩu")) throw Error();
    await guard(db, target);
    await provision(db, action, username, pass);
    console.log("Đã cập nhật quản trị viên.");
  } finally { await db.$disconnect(); }
}
run().catch(() => {
  console.error("Không thể hoàn tất. Kiểm tra lệnh, đích, trạng thái tài khoản và dữ liệu nhập.");
  process.exitCode = 1;
});
