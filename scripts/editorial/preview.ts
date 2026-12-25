import { expansion } from "./expansion";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--dry-run") || !process.env.A123_REVIEW)
  throw Error("Đặt A123_REVIEW tới thư mục bản duyệt. Chỉ hỗ trợ --dry-run.");
const { sites, updates, editions, photos, hash } = expansion(process.env.A123_REVIEW);
console.log("OFFLINE · SHA-256", hash);
for (const { slug, data } of sites) console.log("CREATE IF ABSENT",slug,data.milestones.length,"mốc");
for (const { slug, data, base } of updates) console.log("APPEND IF MATCH",slug,
  data.article.sections.length-base.article.sections.length,"phần",data.milestones.length-base.milestones.length,"mốc");
for (const e of editions) console.log("REVIEW EDITION",e.slug,e.article.sections.length,"phần",e.milestones.length,"mốc");
console.log("Tư liệu hợp lệ, chưa upload",photos.length);
for (const p of photos) console.log(p.slug, p.file, p.target);
