import { mediaRequest } from "../../../../../modules/media/http";

export function POST(request: Request) {
  return mediaRequest(request);
}
