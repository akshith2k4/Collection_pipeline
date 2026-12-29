import { recordingDateKey, timestamp } from "@/lib/library/time";
import {
  collectorNameFromFolder,
  formatRecordingDateTime,
  parseRecording,
} from "@/lib/recording";
import type { StoredFile } from "@/lib/types";

export const ALL_COLLECTORS = "all";
export const UNASSIGNED_COLLECTOR = "__unassigned__";

export type SortKey = "newest" | "oldest" | "name" | "size";

export const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: "newest", label: "Newest call first" },
  { value: "oldest", label: "Oldest call first" },
  { value: "name", label: "Name A-Z" },
  { value: "size", label: "Largest first" },
];

export interface FilterCriteria {
  query: string;
  collectorFilter: string;
  fromDate: string;
  toDate: string;
}

export interface CollectorOptions {
  names: string[];
  hasUnassigned: boolean;
}

export function buildCollectorOptions(files: StoredFile[]): CollectorOptions {
  const names = new Set<string>();
  let hasUnassigned = false;

  for (const file of files) {
    const name = collectorNameFromFolder(file.folder);
    if (name) names.add(name);
    else hasUnassigned = true;
  }

  return {
    names: Array.from(names).sort((first, second) =>
      first.localeCompare(second, undefined, {
        sensitivity: "base",
        numeric: true,
      }),
    ),
    hasUnassigned,
  };
}

export function hasActiveFilters(criteria: FilterCriteria): boolean {
  return (
    criteria.query.trim().length > 0 ||
    criteria.collectorFilter !== ALL_COLLECTORS ||
    Boolean(criteria.fromDate) ||
    Boolean(criteria.toDate)
  );
}

export function filterFiles(
  files: StoredFile[],
  criteria: FilterCriteria,
): StoredFile[] {
  const tokens = criteria.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return files.filter((file) => {
    const recording = parseRecording(file.name);
    const collector = collectorNameFromFolder(file.folder);

    if (
      criteria.collectorFilter !== ALL_COLLECTORS &&
      (criteria.collectorFilter === UNASSIGNED_COLLECTOR
        ? Boolean(collector)
        : collector !== criteria.collectorFilter)
    ) {
      return false;
    }

    const dateKey = recordingDateKey(file, recording.recordedAt);
    if (criteria.fromDate && (!dateKey || dateKey < criteria.fromDate)) {
      return false;
    }
    if (criteria.toDate && (!dateKey || dateKey > criteria.toDate)) {
      return false;
    }

    if (tokens.length === 0) return true;

    const haystack = [
      file.name,
      file.extension,
      collector ?? "",
      recording.title,
      recording.contactName ?? "",
      recording.phoneNumber ?? "",
      recording.phoneDigits ?? "",
      recording.recordedAt
        ? `${formatRecordingDateTime(recording.recordedAt)} ${recording.recordedAt.toISOString().slice(0, 10)}`
        : "",
    ]
      .join(" ")
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}

export function sortFiles(files: StoredFile[], sort: SortKey): StoredFile[] {
  const next = files.map((file) => ({
    file,
    recording: parseRecording(file.name),
  }));

  next.sort((firstEntry, secondEntry) => {
    const first = firstEntry.file;
    const second = secondEntry.file;

    if (sort === "name") {
      return (
        firstEntry.recording.title.localeCompare(
          secondEntry.recording.title,
          undefined,
          {
            sensitivity: "base",
            numeric: true,
          },
        ) || first.key.localeCompare(second.key)
      );
    }

    if (sort === "size") {
      return (
        second.size - first.size ||
        firstEntry.recording.title.localeCompare(
          secondEntry.recording.title,
          undefined,
          {
            sensitivity: "base",
            numeric: true,
          },
        )
      );
    }

    const firstTime =
      firstEntry.recording.recordedAt?.getTime() ??
      timestamp(first.lastModified);
    const secondTime =
      secondEntry.recording.recordedAt?.getTime() ??
      timestamp(second.lastModified);
    const difference = firstTime - secondTime;

    return (
      (sort === "oldest" ? difference : -difference) ||
      firstEntry.recording.title.localeCompare(
        secondEntry.recording.title,
        undefined,
        {
          sensitivity: "base",
          numeric: true,
        },
      ) ||
      first.key.localeCompare(second.key)
    );
  });

  return next.map((entry) => entry.file);
}
