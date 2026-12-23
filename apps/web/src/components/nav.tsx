"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/cn";

const NAV = [
  { href: "", label: "Overview", id: "overview" },
  { href: "/academic", label: "Academic setup", id: "academic" },
  { href: "/data", label: "Data", id: "data" },
  { href: "/rules", label: "Rules", id: "rules" },
  { href: "/generate", label: "Generate", id: "generate" },
  { href: "/timetables", label: "Timetables", id: "timetables" },
] as const;

export function SideNav({ universityId }: { universityId: string }) {
  const pathname = usePathname();
  const base = `/u/${universityId}`;
  return (
    <nav className="w-[220px] shrink-0 border-r border-line bg-wash px-2 py-3">
      <div className="px-2 pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Work</div>
      <ol className="space-y-0.5">
        {NAV.map((item, i) => {
          const href = `${base}${item.href}`;
          const active =
            item.href === ""
              ? pathname === base
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={item.id}>
              <Link
                href={href}
                className={cx(
                  "flex items-center gap-2 px-2 py-1.5 text-[13px]",
                  active
                    ? "border-l-2 border-navy bg-surface font-medium text-ink"
                    : "border-l-2 border-transparent text-muted hover:text-ink",
                )}
              >
                <span className="w-4 font-mono text-[11px] text-muted">{i + 1}</span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="mt-6 px-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Account</div>
      <Link href="/" className="mt-1 block px-2 py-1.5 text-[13px] text-muted hover:text-ink">
        All universities
      </Link>
    </nav>
  );
}
