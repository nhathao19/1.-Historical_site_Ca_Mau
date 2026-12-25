export function MuseumMark() {
  return <svg width="32" height="32" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect width="40" height="40" rx="4" fill="var(--color-surface)"/>
    <path d="M12 22V14L20 9L28 14V22" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="20" cy="17" r="2.5" fill="var(--color-accent)"/>
  </svg>;
}

const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  sites: "M2 9l10-6 10 6H2z M5 12v6m5-6v6m4-6v6m5-6v6M2 21h20",
  article: "M4 3h16v18H4z M8 8h8M8 12h8M8 16h4",
  media: "M6 3h15v14H6z M3 7v14h14M7 15l4-5 3 3 2-2 4 5M16 7h1",
  search: "M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15 15l6 6",
};

export function OfficeIcon({ name }: { name: keyof typeof paths }) {
  return <svg width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" viewBox="0 0 24 24">
    <path d={paths[name]}/>
  </svg>;
}

export function Overview({ cards }: { cards: [string, number | null, string][] }) {
  return <section id="overview" className="overview" tabIndex={-1} aria-label="Tổng quan lưu trữ">
    {cards.map(([title, count, note]) => <div key={title} className="sheet">
      <span>{title}</span>
      <strong>{count === null ? "—" : String(count).padStart(2, "0")}</strong>
      <p>{note}</p>
    </div>)}
  </section>;
}
