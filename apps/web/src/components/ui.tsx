import { cx } from "@/lib/cn";
import type { ReactNode } from "react";

export function Button({
  children,
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "quiet";
}) {
  const styles = {
    primary: "bg-navy text-white hover:bg-navy-dark",
    secondary: "bg-surface text-ink border border-line hover:bg-wash",
    danger: "bg-bad text-white hover:opacity-90",
    quiet: "bg-transparent text-navy hover:underline px-0",
  } as const;
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-[2px] px-3 py-1.5 text-[13px] font-medium disabled:opacity-50",
        styles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
  required,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] text-muted">
        {label}
        {required ? <span className="text-bad"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[12px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function PageHeader({
  kicker,
  title,
  description,
  action,
}: {
  kicker?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
      <div>
        {kicker ? (
          <div className="mb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">{kicker}</div>
        ) : null}
        <h1 className="text-[22px] font-medium leading-tight text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[13px] text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("border border-line bg-surface p-4", className)}>{children}</section>;
}

export function Chip({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "navy" | "ok" | "warn" | "bad";
}) {
  const tones = {
    neutral: "bg-wash text-muted",
    navy: "bg-navy text-white",
    ok: "bg-ok-wash text-ok",
    warn: "bg-warn-wash text-warn",
    bad: "bg-bad-wash text-bad",
  };
  return (
    <span className={cx("inline-block rounded-[2px] px-1.5 py-0.5 text-[11px] font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function Banner({
  tone,
  title,
  children,
}: {
  tone: "ok" | "warn" | "bad" | "info";
  title: string;
  children?: ReactNode;
}) {
  const tones = {
    ok: "border-ok bg-ok-wash text-ok",
    warn: "border-warn bg-warn-wash text-warn",
    bad: "border-bad bg-bad-wash text-bad",
    info: "border-line bg-wash text-ink",
  };
  return (
    <div className={cx("border px-3 py-2 text-[13px]", tones[tone])}>
      <div className="font-medium">{title}</div>
      {children ? <div className="mt-0.5 opacity-90">{children}</div> : null}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="border border-dashed border-line bg-surface px-4 py-8 text-center">
      <div className="font-medium">{title}</div>
      {children ? <p className="mx-auto mt-1 max-w-lg text-[13px] text-muted">{children}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">{children}</h2>
  );
}
