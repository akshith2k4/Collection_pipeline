import { ArrowClockwise, FolderOpen } from "@phosphor-icons/react";

import type { StorageInfo } from "@/lib/types";

interface EmptyLibraryProps {
  storage: StorageInfo;
  onRefresh: () => void;
  refreshing: boolean;
}

export function EmptyLibrary({
  storage,
  onRefresh,
  refreshing,
}: EmptyLibraryProps) {
  const target = storage.prefix
    ? `${storage.bucket}/${storage.prefix.replace(/\/$/, "")}`
    : storage.bucket;

  return (
    <section className="mt-6 overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="flex flex-col items-center px-6 py-14 text-center sm:py-20">
        <div className="grid size-14 place-items-center rounded-2xl bg-muted-surface text-muted">
          <FolderOpen size={28} weight="duotone" aria-hidden="true" />
        </div>
        <p className="mt-5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-accent">
          Connected and ready
        </p>
        <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink">
          {storage.prefix
            ? "No recordings in this prefix yet"
            : "No recordings in this bucket yet"}
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          Once the phone pipeline uploads to{" "}
          <code className="break-all rounded-md border border-line bg-bg px-1.5 py-0.5 font-mono text-[12px] text-ink-soft">
            {target}
          </code>
          , new recordings will appear here. Refresh to check again.
        </p>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-line bg-raised px-4 text-[13px] font-medium text-ink transition hover:border-line-strong disabled:cursor-wait disabled:opacity-65"
        >
          <ArrowClockwise
            size={15}
            weight="bold"
            aria-hidden="true"
            className={refreshing ? "animate-spin" : ""}
          />
          {refreshing ? "Checking..." : "Check again"}
        </button>
      </div>
    </section>
  );
}
