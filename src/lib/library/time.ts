import type { StoredFile } from "@/lib/types";

export function timestamp(iso: string): number {
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : 0;
}

export function recordingDateKey(
  file: StoredFile,
  recordedAt: Date | null,
): string {
  if (recordedAt) return recordedAt.toISOString().slice(0, 10);

  const modified = Date.parse(file.lastModified);
  return Number.isFinite(modified)
    ? new Date(modified).toISOString().slice(0, 10)
    : "";
}
