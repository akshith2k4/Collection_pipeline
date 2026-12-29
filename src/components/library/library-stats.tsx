import { useMemo } from "react";

import {
  formatBytes,
  formatDateTime,
  formatNumber,
  formatRelative,
} from "@/lib/format";
import { computeLibraryStats } from "@/lib/library/stats";
import type { StoredFile } from "@/lib/types";

interface LibraryStatsProps {
  files: StoredFile[];
}

export function LibraryStats({ files }: LibraryStatsProps) {
  const stats = useMemo(() => computeLibraryStats(files), [files]);

  return (
    <section
      aria-label="Library overview"
      className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line xl:grid-cols-4"
    >
      <div className="bg-surface p-4 sm:p-5">
        <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted sm:text-[11px]">
          Total recordings
        </p>
        <p className="mt-2 text-[1.5rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-ink sm:text-[1.75rem]">
          {formatNumber(files.length)}
        </p>
        <p className="mt-2 text-[11px] leading-snug text-muted sm:text-xs">
          Indexed recursively
        </p>
      </div>

      <div className="bg-surface p-4 sm:p-5">
        <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted sm:text-[11px]">
          Storage used
        </p>
        <p className="mt-2 text-[1.5rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-ink sm:text-[1.75rem]">
          {formatBytes(stats.totalBytes)}
        </p>
        <p className="mt-2 text-[11px] leading-snug text-muted sm:text-xs">
          Across all recordings
        </p>
      </div>

      <div className="bg-surface p-4 sm:p-5">
        <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted sm:text-[11px]">
          Average size
        </p>
        <p className="mt-2 text-[1.5rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-ink sm:text-[1.75rem]">
          {formatBytes(stats.averageBytes)}
        </p>
        <p className="mt-2 text-[11px] leading-snug text-muted sm:text-xs">
          Per recording
        </p>
      </div>

      <div className="bg-surface p-4 sm:p-5">
        <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted sm:text-[11px]">
          Latest upload
        </p>
        <p className="mt-2 text-[1.5rem] font-semibold leading-none tracking-[-0.04em] text-ink sm:text-[1.75rem]">
          {stats.latestUpload ? formatRelative(stats.latestUpload) : "None yet"}
        </p>
        <p
          className="mt-2 text-[11px] leading-snug text-muted sm:text-xs"
          title={
            stats.latestUpload ? formatDateTime(stats.latestUpload) : undefined
          }
        >
          {stats.latestUpload
            ? formatDateTime(stats.latestUpload)
            : "Waiting for first upload"}
        </p>
      </div>
    </section>
  );
}
