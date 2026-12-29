import { MagnifyingGlass, X } from "@phosphor-icons/react";

export function NoMatches({ onClear }: { onClear: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-muted-surface text-muted">
        <MagnifyingGlass size={22} aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold tracking-[-0.01em] text-ink">
        No recordings match
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
        Try a different user, name, number, or date, or clear the filters to see everything.
      </p>
      <button
        type="button"
        onClick={onClear}
        className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-raised px-4 text-xs font-medium text-ink transition hover:border-line-strong"
      >
        <X size={13} weight="bold" aria-hidden="true" />
        Clear search
      </button>
    </div>
  );
}
