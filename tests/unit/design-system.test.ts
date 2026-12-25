import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const globalsCss = readFileSync("src/app/globals.css", "utf8");
const learningCss = readFileSync("src/modules/learning/learning.css", "utf8");
const collectionsCss = readFileSync("src/modules/learning/heritage-collections.module.css", "utf8");
const explorerRefreshCss = readFileSync("src/modules/learning/explorer-refresh.module.css", "utf8");
const shellTsx = readFileSync("src/modules/learning/shell.tsx", "utf8");
const homePageTsx = readFileSync("src/app/page.tsx", "utf8");
const designDoc = readFileSync("docs/DESIGN.md", "utf8");

describe("A-15.1 design tokens and visual layout source checks", () => {
  test("learning.css declares approved Stitch palette, spacing, radius, and local font stacks", () => {
    for (const token of [
      "--canvas: var(--color-surface, #FAF7F0)",
      "--paper: var(--color-surface-container-lowest, #FFFFFF)",
      "--navy: var(--color-primary, #12365B)",
      "--primary: var(--color-secondary, #1466B8)",
      "--gold: var(--color-tertiary, #D7A23A)",
      "--accent: var(--color-accent, #C32635)",
      "--text: var(--color-on-surface, #1C1C18)",
      "--line: var(--color-outline-variant, #C9C6C0)",
      "--font-serif: \"Noto Serif\", Georgia, \"Times New Roman\", serif",
      "--font-sans: \"Be Vietnam Pro\", system-ui, -apple-system, \"Segoe UI\", Arial, sans-serif",
    ]) {
      expect(learningCss).toContain(token);
    }
  });

  test("globals.css ports Stitch @theme tokens with local font fallbacks and zero CDN requests", () => {
    expect(globalsCss).toContain("@theme");
    for (const token of [
      "--color-primary: #12365B",
      "--color-secondary: #1466B8",
      "--color-tertiary: #D7A23A",
      "--color-accent: #C32635",
      "--color-surface: #FAF7F0",
      "--color-surface-container-lowest: #FFFFFF",
      "--color-surface-container-low: #F3F0EA",
      "--color-on-surface: #1C1C18",
      "--color-outline-variant: #C9C6C0",
      "--font-display: \"Noto Serif\"",
      "--font-body: \"Be Vietnam Pro\"",
      "--font-mono: \"Source Code Pro\"",
    ]) {
      expect(globalsCss).toContain(token);
    }
    expect(globalsCss).toContain(".paper-grain");
    expect(globalsCss).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  });

  test("dark theme overrides the shared semantic colors without changing the Stitch light defaults", () => {
    const dark = globalsCss.match(/html\[data-theme="dark"\]\s*\{([\s\S]*?)\}/)?.[1] ?? "";
    for (const token of [
      "--color-surface: #101C2C", "--color-surface-container-lowest: #142337",
      "--color-on-surface: #F4F7FB", "--color-on-surface-variant: #CBD5E1",
      "--color-primary: #B6D8FF", "--color-secondary: #80B9FF",
      "--color-accent: #FF8291", "--color-tertiary: #F1C15C",
      "--color-mangrove: #65D6C3", "--color-purple: #C6B2FF",
    ]) expect(dark).toContain(token);
    expect(dark).toContain("color-scheme: dark");
  });

  test("stylesheets contain zero remote font or CDN requests", () => {
    for (const css of [globalsCss, learningCss, collectionsCss, explorerRefreshCss]) {
      expect(css).not.toMatch(/fonts\.googleapis\.com/i);
      expect(css).not.toMatch(/fonts\.gstatic\.com/i);
      expect(css).not.toMatch(/@import\s+url\(/i);
      expect(css).not.toMatch(/url\(\s*["']?https?:/i);
      expect(css).not.toMatch(/https:\/\//i);
    }
  });

  test("learning stylesheets explicitly disable motion for prefers-reduced-motion: reduce", () => {
    for (const css of [learningCss, collectionsCss, explorerRefreshCss]) {
      expect(css).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
      expect(css).toContain("transition-duration: 0.01ms !important");
    }
  });

  test("heritage collections grid uses 3 columns desktop, 2 tablet, 1 mobile", () => {
    expect(collectionsCss).toContain("grid-template-columns: repeat(3, minmax(0, 1fr))");
    expect(collectionsCss).toMatch(/@media\s*\(max-width:\s*1023px\)[\s\S]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    expect(collectionsCss).toMatch(/@media\s*\(max-width:\s*639px\)[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  });

  test("shell preserves two-line brand, skip link, 4 routes with aria-current, /admin link, and home heading", () => {
    expect(shellTsx).toContain("Bảo tàng số Cà Mau");
    expect(shellTsx).toContain("Giáo dục truyền thống");
    expect(shellTsx).toContain('href="#noi-dung"');
    expect(shellTsx).toContain('aria-label="Điều hướng chính"');
    expect(shellTsx).toContain('href="/admin"');
    expect(shellTsx).toContain("Biên tập");
    for (const route of ['href="/"', 'href="/tim-kiem"', 'href="/truyen-thong"', 'href="/bo-suu-tap"']) {
      expect(shellTsx).toContain(route);
    }
    expect(shellTsx.match(/aria-current=/g)?.length).toBe(4);
    expect(homePageTsx).toContain("Khám phá di sản Cà Mau");
  });

  test("docs/DESIGN.md documents tokens, reduced motion, and responsive rules", () => {
    expect(designDoc).toContain("#FAF7F0");
    expect(designDoc).toContain("#12365B");
    expect(designDoc).toContain("prefers-reduced-motion: reduce");
    expect(designDoc).toContain("390px");
    expect(designDoc).toContain("320px");
  });
});
