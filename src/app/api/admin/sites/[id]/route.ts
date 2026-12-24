import { adminRequest } from "../../../../../modules/sites/admin-http";

type Context = { params: Promise<{ id: string }> };

async function handle(request: Request, { params }: Context) {
  return adminRequest(request, (await params).id);
}

export { handle as GET, handle as PATCH, handle as DELETE };
