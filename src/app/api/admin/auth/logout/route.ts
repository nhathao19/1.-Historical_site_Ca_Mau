import type { NextRequest } from "next/server";
import { endpoints } from "@/modules/auth/runtime";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return endpoints().logout(request);
}
