import Link from "next/link";
import "./learning.css";
import navStyles from "./shell-nav.module.css";

const paths = {
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  collection: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  next: "m9 5 7 7-7 7", back: "M21 12H3m7-7-7 7 7 7",
  center: "M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM12 2v5m0 10v5M2 12h5m10 0h5",
  plus: "M5 12h14M12 5v14", minus: "M5 12h14",
  temple: "M2 10h20L12 3 2 10Zm3 3v5m5-5v5m4-5v5m5-5v5M3 21h18",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function Shell({
  children,
  tradition = false,
  search = false,
  collections = false,
}: {
  children: React.ReactNode;
  tradition?: boolean;
  search?: boolean;
  collections?: boolean;
}) {
  const isMap = !tradition && !search && !collections;
  const isSearch = search && !tradition && !collections;
  const isCollections = collections && !tradition && !search;
  return <div className="learn">
    <a className="skip" href="#noi-dung">Đến nội dung</a>
    <header><div className="frame mast">
      <Link className="brand" href="/">
        <svg aria-hidden="true" viewBox="0 0 44 44" width="44" height="44">
          <circle cx="22" cy="17" r="9" fill="#f4c44d"/>
          <path fill="#075aa8" d="M3 17q10 0 19 6 9-6 19-6v21H3z"/>
          <path fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" d="M4 20q10 0 18 6 8-6 18-6M4 26q10 0 18 6 8-6 18-6M4 32q10 0 18 6 8-6 18-6"/>
        </svg>
        <span>Giáo dục truyền thống Cà Mau</span>
      </Link>
      <nav aria-label="Điều hướng chính" className={navStyles.nav}>
        <Link aria-current={isMap ? "page" : undefined} href="/"><Icon name="map"/> Bản đồ di tích</Link>
        <Link aria-current={isSearch ? "page" : undefined} href="/tim-kiem"><Icon name="search"/> Tìm di tích</Link>
        <Link aria-current={tradition ? "page" : undefined} href="/truyen-thong"><Icon name="book"/> Truyền thống</Link>
        <Link aria-current={isCollections ? "page" : undefined} href="/bo-suu-tap"><Icon name="collection"/> Bộ sưu tập</Link>
      </nav>
    </div></header>
    <main id="noi-dung" className="frame">{children}</main>
  </div>;
}

export function Landscape() {
  return <svg aria-hidden="true" className="coast" viewBox="0 0 470 120" fill="none">
    <defs>
      <g id="duoc" stroke="#466653" strokeWidth="1.4" strokeLinecap="round">
        <path d="M0 0q9-14 7-30L2-41m5 19 8-13M7-20 24-45M7-25-7-38M7-18q-2 11-16 18M7-14Q8-6 16 0M7-19Q12-6 24-1M8-9 7 1"/>
        <path fill="#8da18a" stroke="none" d="M-19-37q-2-7 8-8-1-8 9-6 1-6 7-4 4-12 18-6 9-3 10 6 12-1 11 9 6 7-6 10-1 5-12 3-7 8-14 2-7 6-12 0-9 3-12-2-9 2-7-4Z"/>
        <path d="M-19-37q-2-7 8-8-1-8 9-6 1-6 7-4 4-12 18-6 9-3 10 6 12-1 11 9M-15-37q8-1 11 3m11-7 8 3 13-8m-10-3 4 6 13 2"/>
      </g>
    </defs>
    <circle cx="294" cy="65" r="33" fill="#f4b238" opacity=".78"/>
    <path stroke="#478fb4" d="M179 58h96m-46-5h26m47 21h78m-60-7h19M36 100h310m-280 6h112m117-1h161m-260 7h83m94-20H136"/>
    <g stroke="#375c48" strokeLinecap="round">
      <path d="M113 31q12-1 18 7 6-12 21-14m13 20q6-1 10 4 5-8 14-8m-107 8q7-1 11 4 4-7 11-8" strokeWidth="2"/>
      <path fill="#78917a" d="M55 95q65-11 103 0zm244 0q76-18 158 0z"/>
      <path fill="#385b49" d="M179 88q32 5 69-3l-12 9h-46zM199 89l6-9h18l9 9zm34-4 5-14m-9 12 16 15"/>
    </g>
    <use href="#duoc" transform="translate(344 91) scale(.76)"/>
    <use href="#duoc" transform="translate(397 92) scale(1.25)"/>
    <use href="#duoc" transform="translate(364 92) scale(.95)"/>
    <use href="#duoc" transform="translate(106 94) scale(.38)"/>
  </svg>;
}
