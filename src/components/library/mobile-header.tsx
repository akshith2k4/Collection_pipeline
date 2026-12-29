import { Waveform } from "@phosphor-icons/react";

import { ThemeToggle } from "@/components/theme-toggle";

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-xl lg:hidden">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-on-accent">
            <Waveform size={19} weight="bold" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-[-0.01em] text-ink">
              Call Archive
            </p>
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
              Recording library
            </p>
          </div>
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}
