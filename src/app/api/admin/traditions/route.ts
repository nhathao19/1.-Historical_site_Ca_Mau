import { requestEdition } from "@/modules/traditions/http";

export function GET(request: Request) { return requestEdition(request); }
export const POST = GET;
