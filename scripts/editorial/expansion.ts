import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { validateSnapshot } from "../../src/modules/communes/boundary-validation";
import { createInput, patchInput } from "../../src/modules/sites/admin-input";
import { safeSource, type Section } from "../../src/modules/sites/article";
import { originals } from "../../src/modules/traditions/content";
import { editionInput } from "../../src/modules/traditions/input";
import { digest, prepare, slugs, targets } from "./pack";

// Fingerprints pin the exact externally reviewed schemas and content, not a user-supplied checksum.
const inputs = [
  ["12-bac-lieu-expansion-reviewed.json", "AD39C782E44E2D1710085434A8C2BA6872D5C32DB0BD32B663F21D528A36DCAF"],
  ["12-existing-article-supplement.json", "5008A3142FBC5A58A48DCA5706342FB85C1FE6E3421024F9B2768A03C7E078E3"],
  ["12-traditions-llvt-only-reviewed.json", "BA675FE2A204C5A9E86DB1454555CA3AB84F355B87E407A81F528B5CBA737BA5"],
  ["12-bac-lieu-photo-candidates/manifest-reviewed.json", "0748599EEB37CDED61090F05671ED9075F60F45B17105E1C0607D78F8177C446"],
  ["12-tradition-photo-candidates/manifest-llvt-only.json", "858E6C0AA7B7A1141D8DF7DF66605E4EE857480A7C71FB6F5C99266BF9EA9A43"],
] as const;
type NewSite = {
  slug: string; name: string; code: string; address: string; introduction: string; biography: string;
  topics: [string,string][]; value: string; sources: string[]; events: [string,string,string,number][];
};
type Block = Omit<Section, "id">;
type Event = { date: string; title: string; description: string };
type Update = { slug: string; sources: string[]; sections: Block[]; events: (Event & { source: number })[] };
type Draft = { slug: string; title: string; lead: string; sources: string[]; sections: Block[]; milestones: Event[] };
type Photo = { slug: string; file: string; visuallyVerified: boolean; target: string; license: string;
  caption: string; credit: string; source: string; url: string; sha256: string; width: number; height: number };

function sha(bytes: Buffer) { return createHash("sha256").update(bytes).digest("hex").toUpperCase(); }
function key(slug: string, field: string) {
  const h = digest([slug, field]);
  return h.slice(0,8) + "-" + h.slice(8,12) + "-5" + h.slice(13,16) + "-a" + h.slice(17,20) + "-" + h.slice(20,32);
}
function block(slug: string, item: Block) {
  return { ...item, id: key(slug, item.heading) };
}
function identity(url: string) {
  assert(safeSource(url), "Nguồn phải dùng HTTPS");
  const parsed = new URL(url);
  if (parsed.hostname === "baocamau.vn") parsed.pathname = parsed.pathname.replace(/^\/index\.php\//, "/");
  return parsed.href;
}
function checkSources(urls: string[], body: unknown) {
  assert(urls.length && new Set(urls.map(identity)).size === urls.length, "Nguồn thiếu hoặc trùng");
  for (const [, list] of JSON.stringify(body).matchAll(/\[([0-9]+(?:,\s*\d+)*)\]/g))
    for (const n of list.split(",")) assert(urls[Number(n)-1], "Sai số nguồn");
}

function fresh(s: NewSite) {
  const { slug, name, address, introduction, sources, code } = s;
  assert.equal(code, "31825");
  const article = { sections: [["Tiểu sử di tích",s.biography], ...s.topics]
    .map(([heading, body]) => block(slug,{ heading, body })), placements: [] };
  const milestones = s.events.map(([dateLabel,title,body,ref], sortOrder) => {
    assert(sources[ref-1]);
    return { dateLabel, title, description: body + " [" + ref + "]", sortOrder };
  });
  const data = { address, introduction, article, milestones,
    educationalValue: [s.value,"","Nguồn tham khảo",...sources].join("\n") };
  checkSources(sources, data);
  assert.equal(createInput({ ...data, slug, name, communeId: key(code,"offline") }).base, slug);
  return { slug, code, name, data };
}

function supplement(s: Update, index: number) {
  const { slug } = s;
  assert.equal(slug, slugs[index]);
  const { after: base, name, code } = prepare(slug);
  const [value,...sources] = base.educationalValue.split("\n");
  assert.equal(sources.splice(0,2).join("\n"), "\nNguồn tham khảo");
  checkSources(s.sources, s.sections);
  const map = s.sources.map(url => {
    const i = sources.findIndex(old => identity(old) === identity(url));
    return i < 0 ? sources.push(url) : i+1;
  });
  const article = { ...base.article, sections: [...base.article.sections, ...s.sections.map(x => block(slug,x))] };
  const milestones = [...base.milestones];
  const extra = s.events.map(e => {
    const ref = map[e.source-1];
    assert(ref);
    return { title: e.title, dateLabel: e.date, description: e.description + " [" + ref + "]", sortOrder: 0 };
  });
  // 1919–2013 before the 2014 milestones. Cái Nhúc 2025 between the 2023 and 2026 dates.
  milestones.splice(index === 1 ? 5 : 0, 0, ...extra);
  const data = { ...base, article, educationalValue: [value,"","Nguồn tham khảo",...sources].join("\n"),
    milestones: milestones.map((m, sortOrder) => ({ ...m, sortOrder })) };
  checkSources(sources, data);
  patchInput(data);
  return { slug, code, name, base, data };
}

function edition(s: Draft) {
  const old = originals[0];
  assert.equal(s.slug, "llvt-ca-mau");
  assert.equal(s.slug, old.slug);
  const sectionMap = [-1, -1, 1, -1, -1];
  const sections = s.sections.map((item,j) => ({
    ...item, id: old.article.sections[sectionMap[j]]?.id ?? key(s.slug,item.heading),
  }));
  const dateKey = (d: string) => d.split("/").map(Number).join("/");
  const milestones = s.milestones.map(({date,title,description},sortOrder) => ({
    title, description, dateLabel: date, sortOrder,
    id: old.milestones.find(m => dateKey(m.dateLabel!) === dateKey(date))?.id ?? key(s.slug,date),
  }));
  checkSources(s.sources, [sections,milestones]);
  return editionInput({ slug: s.slug, title: s.title, lead: s.lead, sources: s.sources,
    article: { sections, placements: [] }, milestones });
}

export function expansion(root: string) {
  function read<T>(index: number): T {
    const [path, expected] = inputs[index];
    const bytes = readFileSync(join(root,path));
    assert.equal(sha(bytes), expected, "Tệp ngoài bản duyệt " + path);
    return JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/,""));
  }
  const areas = validateSnapshot();
  const sites = read<{ articles: NewSite[] }>(0).articles.map(fresh);
  const updates = read<{ updates: Update[] }>(1).updates.map(supplement);
  const editions = read<{ editions: Draft[] }>(2).editions.map(s => edition(s));
  assert.deepEqual([sites.length,updates.length,editions.length], [6,3,1]);
  assert.deepEqual(editions.map(e => e.slug), ["llvt-ca-mau"]);
  assert.equal(new Set([...targets, ...sites.map(s => s.slug), ...editions.map(e => e.slug)]).size,14);
  assert.equal(areas.find(a => a.sourceCode === "31825")?.name, "Phường Bạc Liêu");
  assert.equal(sites.flatMap(s => s.data.milestones).length,24);
  assert.equal(editions.flatMap(s => s.milestones).length,8);

  const photos = [3,4].flatMap(i => {
    const rows = read<Photo[]>(i);
    const approved = rows.filter(p => p.visuallyVerified === true && p.target !== "REJECT");
    assert.equal(approved.length, i === 3 ? 7 : 1);
    assert.equal(approved.filter(p => p.target === "hero").length, i === 3 ? 4 : 1);
    return approved.map(p => {
      if (i === 4) assert.equal(p.slug, "llvt-ca-mau");
      assert(/^[\w-]+\.jpg$/.test(p.file) && p.caption && p.credit && safeSource(p.source) && safeSource(p.url));
      const path = join(dirname(inputs[i][0]),p.file);
      const bytes = readFileSync(join(root,path));
      assert.equal(sha(bytes),p.sha256,p.file);
      assert.equal(bytes.readUInt16BE(),0xffd8);
      const data = i === 3 ? sites.find(s => s.slug === p.slug)?.data : editions.find(s => s.slug === p.slug);
      assert(data);
      let target = p.target;
      if (target === "section:architecture") {
        const section = data.article.sections.find(s => /kiến trúc/i.test(s.heading));
        assert(section);
        target = "section:" + section.id;
      } else if (target.startsWith("milestone:")) {
        const date = target.slice(10).split("-").reverse().join("/");
        const m = data.milestones.find(m => m.dateLabel === date);
        assert(m && "id" in m && m.id);
        target = "milestone:" + m.id;
      } else assert(target === "gallery" || target === "hero");
      return { ...p, path, target, bytes: bytes.length };
    });
  });
  assert.equal(new Set(photos.map(p => p.sha256)).size, photos.length);
  const plan = { sites, updates, editions, photos };
  return { ...plan, hash: digest(plan) };
}
export type Expansion = ReturnType<typeof expansion>;
