import { CaretRight } from "@phosphor-icons/react";
import type { CSSProperties } from "react";

import { FileGlyph } from "@/components/file-glyph";
import { formatRelative } from "@/lib/format";
import {
  collectorNameFromFolder,
  formatRecordingDateTime,
  parseRecording,
} from "@/lib/recording";
import type { StoredFile, TranscriptionRecord } from "@/lib/types";

interface FileRowProps {
  file: StoredFile;
  index: number;
  selected: boolean;
  transcription?: TranscriptionRecord;
  onSelect: (key: string) => void;
}

export function FileRow({
  file,
  index,
  selected,
  transcription,
  onSelect,
}: FileRowProps) {
  const recording = parseRecording(file.name);
  const collectorName =
    collectorNameFromFolder(file.folder) ?? "Unassigned";
  const timingLabel = recording.recordedAt
    ? formatRecordingDateTime(recording.recordedAt)
    : formatRelative(file.lastModified);

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(file.key)}
        aria-current={selected ? "true" : undefined}
        style={{ "--row-index": index } as CSSProperties}
        className={`row-enter group relative flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors focus-visible:-outline-offset-2 sm:gap-4 sm:px-5 sm:py-4 ${
          selected ? "bg-accent-soft/70" : "hover:bg-raised"
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-2 left-0 w-[3px] rounded-r-full transition-colors ${
            selected ? "bg-accent" : "bg-transparent"
          }`}
        />

        <FileGlyph />

        <span className="min-w-0 flex-1">
          <span
            className="block truncate text-sm font-medium text-ink"
            title={file.name}
          >
            {recording.title}
          </span>
          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
            <span className="shrink-0 font-medium text-ink-soft">
              {collectorName}
            </span>
            <span
              aria-hidden="true"
              className="hidden text-faint sm:inline"
            >
              ·
            </span>
            <span className="shrink-0 tabular-nums">{timingLabel}</span>
            {transcription ? (
              <span
                className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.1em] ${
                  transcription.status === "completed"
                    ? "bg-success-soft text-success"
                    : transcription.status === "failed"
                      ? "bg-danger-soft text-danger"
                      : "bg-accent-soft text-accent"
                }`}
              >
                {transcription.status === "completed"
                  ? "Transcribed"
                  : transcription.status === "failed"
                    ? "Failed"
                    : "Transcribing"}
              </span>
            ) : null}
          </span>
        </span>

        <span className="hidden shrink-0 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-faint md:inline">
          {file.extension}
        </span>

        <span
          className={`grid size-8 shrink-0 place-items-center rounded-full border transition-colors ${
            selected
              ? "border-accent bg-accent text-on-accent"
              : "border-line bg-bg text-muted group-hover:border-accent group-hover:text-accent"
          }`}
        >
          <CaretRight size={14} weight="bold" aria-hidden="true" />
        </span>
      </button>
    </li>
  );
}
