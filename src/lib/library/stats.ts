import { timestamp } from "@/lib/library/time";
import type { StoredFile } from "@/lib/types";

export interface LibraryStats {
  totalBytes: number;
  averageBytes: number;
  latestUpload: string | null;
}

export function computeLibraryStats(files: StoredFile[]): LibraryStats {
  let totalBytes = 0;
  let latestUpload = 0;

  for (const file of files) {
    totalBytes += file.size;

    const modified = timestamp(file.lastModified);
    if (modified > latestUpload) latestUpload = modified;
  }

  return {
    totalBytes,
    averageBytes: files.length > 0 ? totalBytes / files.length : 0,
    latestUpload:
      latestUpload > 0 ? new Date(latestUpload).toISOString() : null,
  };
}
