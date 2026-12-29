import {
  FileAudio,
  HardDrives,
  ShieldCheck,
  Waveform,
} from "@phosphor-icons/react";

import { formatNumber, formatPrefix } from "@/lib/format";
import type { StorageInfo } from "@/lib/types";

interface SidebarProps {
  storage: StorageInfo | null;
  total: number;
  loading: boolean;
}

export function Sidebar({ storage, total, loading }: SidebarProps) {
  const connectionLabel = storage
    ? "Connected bucket"
    : loading
      ? "Connecting"
      : "Not connected";

  return (
    <aside
      aria-label="Library navigation"
      className="sidebar-surface sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-sidebar-line px-4 py-5 text-sidebar-ink lg:flex lg:self-start"
    >
      <div className="flex items-center gap-3 px-2">
        <div className="grid size-10 shrink-0 place-items-center rounded-[0.85rem] bg-sidebar-accent text-[#1d0f0a] shadow-[0_10px_28px_-12px_rgba(255,122,85,0.7)]">
          <Waveform size={21} weight="bold" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold tracking-[-0.02em] text-sidebar-ink">
            Call Archive
          </p>
          <p className="mt-0.5 text-[11px] text-sidebar-muted">
            Recording library
          </p>
        </div>
      </div>

      <p className="mt-8 px-3 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-sidebar-muted">
        Library
      </p>

      <nav aria-label="Library" className="mt-2 flex flex-col gap-1">
        <div
          aria-current="page"
          className="flex w-full items-center gap-2.5 rounded-xl bg-sidebar-active px-3 py-2.5 text-left text-[13px] font-medium text-sidebar-ink"
        >
          <FileAudio
            size={16}
            weight="regular"
            aria-hidden="true"
            className="text-sidebar-accent"
          />
          <span className="min-w-0 flex-1 truncate">All recordings</span>
          <span className="rounded-md bg-sidebar-accent px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#1d0f0a]">
            {loading ? "—" : formatNumber(total)}
          </span>
        </div>
      </nav>

      <div className="mt-auto space-y-3 pt-8">
        <div className="rounded-2xl border border-sidebar-line bg-white/[0.04] p-3.5">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${
                storage ? "bg-[#69c9a1]" : "bg-sidebar-muted"
              }`}
            />
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.15em] text-sidebar-muted">
              {connectionLabel}
            </p>
            <HardDrives
              size={14}
              aria-hidden="true"
              className="ml-auto text-sidebar-muted"
            />
          </div>

          <p
            className="mt-2.5 truncate font-mono text-xs font-medium text-sidebar-ink"
            title={storage?.bucket}
          >
            {storage?.bucket ?? (loading ? "Connecting..." : "Not connected")}
          </p>

          <dl className="mt-2.5 space-y-1.5 border-t border-sidebar-line pt-2.5 text-[11px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sidebar-muted">Region</dt>
              <dd className="font-mono text-sidebar-ink">
                {storage?.region ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="shrink-0 text-sidebar-muted">Prefix</dt>
              <dd
                className="truncate font-mono text-sidebar-ink"
                title={storage ? formatPrefix(storage.prefix) : undefined}
              >
                {storage ? formatPrefix(storage.prefix) : "—"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex items-start gap-2.5 px-1.5">
          <ShieldCheck
            size={16}
            aria-hidden="true"
            className="mt-px shrink-0 text-sidebar-accent"
          />
          <p className="text-[11px] leading-relaxed text-sidebar-muted">
            Credentials stay on the server. Previews use links that expire
            after 15 minutes.
          </p>
        </div>
      </div>
    </aside>
  );
}
