import { ShieldCheck } from "@phosphor-icons/react";

import { formatDateTime, formatRelative } from "@/lib/format";

interface LibraryFooterProps {
  fetchedAt: string;
}

export function LibraryFooter({ fetchedAt }: LibraryFooterProps) {
  return (
    <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-faint">
      <p className="flex items-center gap-1.5">
        <ShieldCheck size={13} aria-hidden="true" />
        Signed previews expire after 15 minutes.
      </p>
      <p title={formatDateTime(fetchedAt)}>
        Last synced {formatRelative(fetchedAt)}
      </p>
    </footer>
  );
}
