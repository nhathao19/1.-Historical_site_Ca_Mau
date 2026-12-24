import { afterEach, expect, it, vi } from "vitest";
import { api, pointsPayload, problem, Problem, sites } from "../../src/app/admin/client";

afterEach(() => { vi.unstubAllGlobals(); });

const point = { key: "a", dateLabel: " ", description: "", title: "  Mốc  ", sortOrder: "9" };
it("giữ số thứ tự do quản trị viên đặt và loại khóa giao diện", () => {
  expect(pointsPayload([point])).toEqual([{ dateLabel: null, description: null, title: "Mốc", sortOrder: 9 }]);
  expect(pointsPayload([])).toEqual([]);
});
it.each(["", "-1", "0.1", "2147483648", "09"])("chặn thứ tự sai hoặc trùng %s", sortOrder => {
  expect(() => pointsPayload([point, { ...point, key: "b", sortOrder }])).toThrow(Problem);
});
it.each(["POST", "PATCH", "DELETE"])("gửi JSON cùng nguồn cho %s", async method => {
  const send = vi.fn().mockResolvedValue(Response.json({ data: {} }, { status: 202 }));
  vi.stubGlobal("fetch", send);
  expect((await api(sites, method)).status).toBe(202);
  expect(send).toHaveBeenCalledWith(sites, expect.objectContaining({
    method, mode: "same-origin", redirect: "error", cache: "no-store", body: "{}",
    headers: { "Content-Type": "application/json", "X-Admin-Request": "1" },
  }));
});
it.each([400, 403, 409, 413, 415, 422, 503])("giữ lỗi hợp đồng %i", async status => {
  const error = { message: "Không thể lưu.", fields: { name: "Nhập tên." } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error }, { status })));
  await expect(api(sites)).rejects.toMatchObject({ status, ...error });
});
it("không chuyển thông tin kỹ thuật từ ngoại lệ mạng ra giao diện", () => {
  expect(problem(new Error("internal")).message).not.toContain("internal");
});
