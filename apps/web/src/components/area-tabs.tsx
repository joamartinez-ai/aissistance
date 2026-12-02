"use client";

import { m } from "@/i18n";
import { AREA_SLUGS } from "@aissistance/core";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Main navigation: the home dashboard and one tab per area, with the current one marked. */
export function AreaTabs() {
  const path = usePathname();
  const tabs = [
    { href: "/", label: m.nav.home },
    ...AREA_SLUGS.map((a) => ({ href: `/areas/${a}`, label: m.areas[a] })),
  ];
  return (
    <nav aria-label={m.nav.areas} className="-mb-px flex gap-5 overflow-x-auto text-sm">
      {tabs.map((t) => {
        const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 py-2 ${
              active
                ? "border-accent font-medium text-ink"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
