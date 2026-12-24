import type { NextRequest } from "next/server";
import { endpoints } from "@/modules/auth/runtime";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return endpoints().session(request);
}
