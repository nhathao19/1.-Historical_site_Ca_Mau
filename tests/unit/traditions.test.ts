import { publicReadings } from "../../src/modules/traditions/service";
import { expect, test } from "vitest";
import { originals } from "../../src/modules/traditions/content";
import { editionInput } from "../../src/modules/traditions/input";

test("fallback articles keep their anchors, validated sources and stable points", () => {
  expect(originals.map(o => editionInput(o).slug)).toEqual(["llvt-ca-mau", "trung-doan-896"]);
  const first = originals[0];
  for (const changes of [{ sources: ["javascript:alert(1)"] }, { sources: [] }, { siteId: "a" },
    { slug: "x/y" }, { lead: "" }, { article: null }, { milestones: [{ ...first.milestones[0], id: first.article.sections[0].id }] }])
    expect(() => editionInput({ ...first, ...changes })).toThrow();
});

test("configured database failures cannot bring back a withdrawn original", async () => {
  const broken = () => { throw Error("offline"); };
  expect(await publicReadings("configured", broken)).toBeNull();
  expect(await publicReadings("configured", () => ({
    traditionArticle: { findMany: async () => { throw Error("query failed"); } },
  } as unknown as import("../../src/generated/prisma/client").PrismaClient))).toBeNull();
  expect(await publicReadings(undefined, broken)).toHaveLength(2);
});
