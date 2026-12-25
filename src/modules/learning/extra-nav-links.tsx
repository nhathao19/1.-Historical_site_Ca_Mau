import Link from "next/link";

export function ExtraNavLinks({
  journey,
  presentation,
  activeClass,
  inactiveClass,
}: {
  journey: boolean;
  presentation: boolean;
  activeClass: string;
  inactiveClass: string;
}) {
  return (
    <>
      <Link
        aria-current={journey ? "page" : undefined}
        href="/hanh-trinh"
        className={journey ? activeClass : inactiveClass}
      >
        Hành trình
      </Link>
      <Link
        aria-current={presentation ? "page" : undefined}
        href="/trinh-chieu"
        className={presentation ? activeClass : inactiveClass}
      >
        Trình chiếu
      </Link>
    </>
  );
}
