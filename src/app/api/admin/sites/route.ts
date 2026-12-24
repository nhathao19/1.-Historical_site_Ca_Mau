import { adminRequest } from "../../../../modules/sites/admin-http";

export function GET(request: Request) {
  return adminRequest(request);
}

export function POST(request: Request) {
  return adminRequest(request);
}
