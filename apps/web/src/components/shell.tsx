import type { ReactNode } from "react";
import Link from "next/link";
import type { Workspace } from "@/server/workspace";
import { setActiveTermAction } from "@/server/actions";

export function WorkspaceHeader({ ws }: { ws: Workspace }) {
  const { uni, activeTerm } = ws;
  return (
    <header className="flex h-12 items-center justify-between border-b border-line bg-surface px-4">
      <div className="flex items-center gap-4">
        <Link href="/" className="text-[13px] font-medium text-navy">
          ClassRoomAllocation
        </Link>
        <span className="text-line">|</span>
        <span className="text-[13px] font-medium">{uni.shortName}</span>
        <span className="text-[13px] text-muted">{uni.name}</span>
      </div>
      <div className="flex items-center gap-3 text-[13px]">
        {uni.terms.length ? (
          <form action={setActiveTermAction.bind(null, uni.id)} className="flex items-center gap-2">
            <label className="text-muted">{uni.termLabel}</label>
            <select name="termId" defaultValue={activeTerm?.id} className="w-auto min-w-[160px]">
              {uni.terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.academicYear.name} · {t.name}
                </option>
              ))}
            </select>
            <button type="submit" className="text-[12px] text-navy hover:underline">
              Switch
            </button>
          </form>
        ) : (
          <span className="text-muted">No {uni.termLabel.toLowerCase()} yet</span>
        )}
        <span className="text-muted">{uni.timezone}</span>
      </div>
    </header>
  );
}

export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}
