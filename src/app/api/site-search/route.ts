import { publicQuery } from "../../../modules/sites/public-http";
import { searchPublicSites } from "../../../modules/sites/public-search";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  return publicQuery(db => searchPublicSites(db, query));
}
