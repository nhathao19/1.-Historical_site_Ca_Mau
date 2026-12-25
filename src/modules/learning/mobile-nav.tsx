"use client";

import Link from "next/link";
import { useState } from "react";

type NavItem = {
  href: string;
  label: string;
  active: boolean;
};

export function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        id="mobileMenuBtn"
        type="button"
        aria-label="Mở menu điều hướng"
        aria-expanded={open}
        aria-controls="mobileNav"
        onClick={() => setOpen(v => !v)}
        className="lg:hidden shrink-0 inline-flex items-center justify-center w-10 h-10 bg-surface-container-lowest border border-outline-variant rounded text-primary hover:border-primary transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-secondary focus-visible:outline-offset-2"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {open ? (
            <path d="M18 6 6 18M6 6l12 12" />
          ) : (
            <path d="M4 6h16M4 12h16M4 18h16" />
          )}
        </svg>
      </button>

      {open && (
        <div
          id="mobileNav"
          className="lg:hidden absolute left-0 right-0 top-full border-t border-b border-outline-variant bg-surface-container-lowest px-gutter-md py-gutter-md shadow-sm"
        >
          <nav aria-label="Điều hướng di động" className="flex flex-col gap-gutter-sm">
            {items.map(item => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={
                  item.active
                    ? "px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container font-label text-label-lg"
                    : "px-gutter-md py-gutter-sm rounded text-on-surface hover:bg-surface-container-low font-label text-label-lg"
                }
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border-t border-outline-variant mt-gutter-xs pt-gutter-sm text-secondary font-label text-label-md"
            >
              Cổng biên tập (Admin)
            </Link>
          </nav>
        </div>
      )}
    </>
  );
}
