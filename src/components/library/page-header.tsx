import { ArrowClockwise } from "@phosphor-icons/react";

import { ThemeToggle } from "@/components/theme-toggle";

interface PageHeaderProps {
  busy: boolean;
  onRefresh: () => void;
}

export function PageHeader({ busy, onRefresh }: PageHeaderProps) {
  return (
    <header className="pt-7 sm:pt-10">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-accent">
            <span aria-hidden="true" className="h-px w-5 bg-accent" />
            S3 recording pipeline
          </p>
          <h1 className="mt-3 text-[2.15rem] font-semibold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[2.75rem]">
            Call library
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Browse, play, and download every call recording your phone pipeline
            has stored in S3.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onRefresh}
            disabled={busy}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[13px] font-medium text-ink transition hover:border-line-strong hover:bg-raised disabled:cursor-wait disabled:opacity-65"
          >
            <ArrowClockwise
              size={15}
              weight="bold"
              aria-hidden="true"
              className={busy ? "animate-spin" : ""}
            />
            {busy ? "Refreshing" : "Refresh"}
          </button>
          <div className="hidden lg:block">
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
