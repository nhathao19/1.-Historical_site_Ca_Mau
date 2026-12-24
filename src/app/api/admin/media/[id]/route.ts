import { mediaRequest } from "../../../../../modules/media/http";

async function handle(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return mediaRequest(request, (await params).id);
}

export { handle as PATCH, handle as DELETE };
