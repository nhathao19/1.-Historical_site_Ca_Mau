import { listHeritageCollections } from "../../../modules/sites/heritage-collections";
import { publicQuery } from "../../../modules/sites/public-http";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  return publicQuery(db =>
    listHeritageCollections(db, query, { origin: process.env.MEDIA_DELIVERY_ORIGIN }),
  );
}
