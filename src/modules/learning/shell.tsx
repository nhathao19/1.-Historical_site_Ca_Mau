import Link from "next/link";
import "./learning.css";
import navStyles from "./shell-nav.module.css";
import { ExtraNavLinks } from "./extra-nav-links";
import { MobileNav } from "./mobile-nav";
import { ThemeToggle } from "./theme-toggle";

const paths = {
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  collection: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  next: "m9 5 7 7-7 7",
  back: "M21 12H3m7-7-7 7 7 7",
  center: "M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM12 2v5m0 10v5M2 12h5m10 0h5",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  temple: "M2 10h20L12 3 2 10Zm3 3v5m5-5v5m4-5v5m5-5v5M3 21h18",
  edit: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15l2 2 4-4",
  refresh: "M3 12a9 9 0 0 1 15.3-6.4L21 8m0-5v5h-5m5 4a9 9 0 0 1-15.3 6.4L3 16m0 5v-5h5",
};

export function Icon({ name, className }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Shell({
  children,
  tradition = false,
  search = false,
  collections = false,
  journey = false,
  presentation = false,
}: {
  children: React.ReactNode;
  tradition?: boolean;
  search?: boolean;
  collections?: boolean;
  journey?: boolean;
  presentation?: boolean;
}) {
  const isMap = !tradition && !search && !collections && !journey && !presentation;
  const isSearch = search && !tradition && !collections && !journey && !presentation;
  const isCollections = collections && !tradition && !search && !journey && !presentation;
  const isJourney = journey && !tradition && !search && !collections && !presentation;
  const isPresentation = presentation && !tradition && !search && !collections && !journey;

  const navItems = [
    { href: "/", label: "Bản đồ di tích", active: isMap },
    { href: "/tim-kiem", label: "Tìm di tích", active: isSearch },
    { href: "/truyen-thong", label: "Truyền thống", active: tradition },
    { href: "/bo-suu-tap", label: "Bộ sưu tập", active: isCollections },
    { href: "/hanh-trinh", label: "Hành trình", active: isJourney },
    { href: "/trinh-chieu", label: "Trình chiếu", active: isPresentation },
  ];

  const activeClass =
    "font-label text-label-lg text-primary border-b-2 border-accent pb-1 transition-colors duration-state-change";
  const inactiveClass =
    "font-label text-label-lg text-on-surface-variant hover:text-primary pb-1 border-b-2 border-transparent transition-colors duration-state-change";

  return (
    <div className="learn min-h-screen flex flex-col paper-grain">
      <a className="skip" href="#noi-dung">Đến nội dung</a>
      <header className="sticky top-0 z-30 bg-surface border-b border-outline-variant shadow-[0_1px_0_0_var(--color-outline-variant)]">
        <div aria-hidden="true" style={{ height: "3px", background: "var(--theme-accent-stripe)" }} />
        <div className="max-w-[1440px] mx-auto px-3 sm:px-gutter-md xl:px-gutter-xl h-20 flex items-center justify-between gap-2 sm:gap-gutter-sm lg:gap-gutter-md xl:gap-gutter-lg min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 sm:gap-gutter-sm md:gap-gutter-md focus-visible:outline-2 focus-visible:outline-secondary focus-visible:outline-offset-2 rounded min-w-0 flex-1 lg:flex-initial lg:shrink-0"
          >
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true" className="w-9 h-9 sm:w-10 sm:h-10 shrink-0">
              <rect width="40" height="40" rx="4" fill="#12365B" />
              <path d="M8 28C12 24 16 24 20 28C24 32 28 32 32 28" stroke="#D7A23A" strokeWidth="2" strokeLinecap="round" />
              <path d="M12 22V14L20 9L28 14V22" stroke="#FAF7F0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="20" cy="17" r="2.5" fill="#C32635" />
            </svg>
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-[16px] sm:text-headline-sm text-primary leading-tight truncate">Bảo tàng số Cà Mau</span>
              <span className="font-label text-[11px] sm:text-label-sm text-on-surface-variant tracking-wide truncate">Giáo dục truyền thống</span>
            </div>
          </Link>

          <nav aria-label="Điều hướng chính" className={`hidden lg:flex items-center gap-gutter-lg xl:gap-gutter-xl min-w-0 ${navStyles.nav}`}>
            <Link aria-current={isMap ? "page" : undefined} href="/" className={isMap ? activeClass : inactiveClass}>
              Bản đồ di tích
            </Link>
            <Link aria-current={isSearch ? "page" : undefined} href="/tim-kiem" className={isSearch ? activeClass : inactiveClass}>
              Tìm di tích
            </Link>
            <Link aria-current={tradition ? "page" : undefined} href="/truyen-thong" className={tradition ? activeClass : inactiveClass}>
              Truyền thống
            </Link>
            <Link aria-current={isCollections ? "page" : undefined} href="/bo-suu-tap" className={isCollections ? activeClass : inactiveClass}>
              Bộ sưu tập
            </Link>
            <ExtraNavLinks
              journey={isJourney}
              presentation={isPresentation}
              activeClass={activeClass}
              inactiveClass={inactiveClass}
            />
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-gutter-sm shrink-0">
            <ThemeToggle />
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[40px] bg-surface-container-lowest text-primary border border-outline-variant rounded font-label text-label-md hover:border-secondary hover:bg-primary-container transition-colors duration-state-change"
            >
              <Icon name="edit" className="w-4 h-4 shrink-0" />
              <span>Biên tập</span>
            </Link>
            <MobileNav items={navItems} />
          </div>
        </div>
      </header>

      <main
        id="noi-dung"
        className="flex-1 max-w-[1440px] w-full min-w-0 mx-auto px-3 sm:px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg"
      >
        {children}
      </main>

      <footer className="border-t border-outline-variant bg-surface-container-low mt-section">
        <div className="max-w-[1440px] mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
          <p className="font-body text-body-sm text-on-surface-variant m-0">
            Bảo tàng số Cà Mau – Không gian giáo dục truyền thống cho đoàn viên, thanh niên và người học.
          </p>
          <span className="font-label text-label-sm text-on-surface-variant">
            Dữ liệu địa giới chuẩn hóa • Bản đồ MapLibre
          </span>
        </div>
      </footer>
    </div>
  );
}

export function Landscape() {
  return (
    <svg aria-hidden="true" className="coast" viewBox="0 0 470 120" fill="none">
      <defs>
        <g id="duoc" stroke="#466653" strokeWidth="1.4" strokeLinecap="round">
          <path d="M0 0q9-14 7-30L2-41m5 19 8-13M7-20 24-45M7-25-7-38M7-18q-2 11-16 18M7-14Q8-6 16 0M7-19Q12-6 24-1M8-9 7 1" />
          <path fill="#8da18a" stroke="none" d="M-19-37q-2-7 8-8-1-8 9-6 1-6 7-4 4-12 18-6 9-3 10 6 12-1 11 9 6 7-6 10-1 5-12 3-7 8-14 2-7 6-12 0-9 3-12-2-9 2-7-4Z" />
          <path d="M-19-37q-2-7 8-8-1-8 9-6 1-6 7-4 4-12 18-6 9-3 10 6 12-1 11 9M-15-37q8-1 11 3m11-7 8 3 13-8m-10-3 4 6 13 2" />
        </g>
      </defs>
      <circle cx="294" cy="65" r="33" fill="#f4b238" opacity=".78" />
      <path stroke="#478fb4" d="M179 58h96m-46-5h26m47 21h78m-60-7h19M36 100h310m-280 6h112m117-1h161m-260 7h83m94-20H136" />
      <g stroke="#375c48" strokeLinecap="round">
        <path d="M113 31q12-1 18 7 6-12 21-14m13 20q6-1 10 4 5-8 14-8m-107 8q7-1 11 4 4-7 11-8" strokeWidth="2" />
        <path fill="#78917a" d="M55 95q65-11 103 0zm244 0q76-18 158 0z" />
        <path fill="#385b49" d="M179 88q32 5 69-3l-12 9h-46zM199 89l6-9h18l9 9zm34-4 5-14m-9 12 16 15" />
      </g>
      <use href="#duoc" transform="translate(344 91) scale(.76)" />
      <use href="#duoc" transform="translate(397 92) scale(1.25)" />
      <use href="#duoc" transform="translate(364 92) scale(.95)" />
      <use href="#duoc" transform="translate(106 94) scale(.38)" />
    </svg>
  );
}
