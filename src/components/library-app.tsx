"use client";

import {
  ArrowClockwise,
  ArrowsDownUp,
  CaretDown,
  CaretLeft,
  CaretRight,
  CloudSlash,
  FileAudio,
  FolderOpen,
  HardDrives,
  MagnifyingGlass,
  ShieldCheck,
  Waveform,
  X,
} from "@phosphor-icons/react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import { FileGlyph } from "@/components/file-glyph";
import { FileInspector } from "@/components/file-inspector";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  formatBytes,
  formatDateTime,
  formatNumber,
  formatPrefix,
  formatRelative,
  pluralize,
} from "@/lib/format";
import {
  collectorNameFromFolder,
  formatRecordingDateTime,
  parseRecording,
} from "@/lib/recording";
import {
  isTranscriptionsMap,
} from "@/lib/transcription/records";
import type {
  FilesResponse,
  StorageInfo,
  StoredFile,
  TranscriptionRecord,
} from "@/lib/types";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
const DEFAULT_PAGE_SIZE: PageSize = 10;
const ALL_COLLECTORS = "all";
const UNASSIGNED_COLLECTOR = "__unassigned__";

type SortKey = "newest" | "oldest" | "name" | "size";

const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: "newest", label: "Newest call first" },
  { value: "oldest", label: "Oldest call first" },
  { value: "name", label: "Name A-Z" },
  { value: "size", label: "Largest first" },
];

interface ErrorInfo {
  message: string;
  code?: string;
  missing?: string[];
}

class ApiFailure extends Error {
  readonly code?: string;
  readonly missing?: string[];

  constructor(info: ErrorInfo) {
    super(info.message);
    this.name = "ApiFailure";
    this.code = info.code;
    this.missing = info.missing;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isStoredFile(value: unknown): value is StoredFile {
  if (!isRecord(value)) return false;

  return (
    typeof value.key === "string" &&
    typeof value.name === "string" &&
    typeof value.folder === "string" &&
    typeof value.extension === "string" &&
    typeof value.size === "number" &&
    Number.isFinite(value.size) &&
    typeof value.lastModified === "string" &&
    (value.etag === null || typeof value.etag === "string") &&
    typeof value.storageClass === "string"
  );
}

function isFilesResponse(value: unknown): value is FilesResponse {
  if (
    !isRecord(value) ||
    !Array.isArray(value.files) ||
    !value.files.every(isStoredFile) ||
    !isRecord(value.storage) ||
    typeof value.fetchedAt !== "string" ||
    !isTranscriptionsMap(value.transcriptions)
  ) {
    return false;
  }

  const { storage } = value;

  return (
    typeof storage.bucket === "string" &&
    typeof storage.region === "string" &&
    typeof storage.prefix === "string"
  );
}

function parseErrorPayload(payload: unknown): ErrorInfo {
  const fallback =
    "S3 could not complete the request. Check the server logs and bucket configuration.";

  if (!isRecord(payload) || !isRecord(payload.error)) {
    return { message: fallback };
  }

  const { code, message, missing } = payload.error;
  const normalizedCode = typeof code === "string" && code ? code : undefined;
  const normalizedMessage =
    typeof message === "string" && message ? message : fallback;
  const normalizedMissing = Array.isArray(missing)
    ? missing.filter((item): item is string => typeof item === "string")
    : [];

  return {
    message: normalizedMessage,
    ...(normalizedCode ? { code: normalizedCode } : {}),
    ...(normalizedMissing.length > 0
      ? { missing: normalizedMissing }
      : {}),
  };
}

function toErrorInfo(error: unknown): ErrorInfo {
  if (error instanceof ApiFailure) {
    return {
      message: error.message,
      ...(error.code ? { code: error.code } : {}),
      ...(error.missing?.length ? { missing: error.missing } : {}),
    };
  }

  return {
    message:
      "The library could not be loaded. Check the server connection and try again.",
  };
}

function timestamp(iso: string): number {
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : 0;
}

function recordingDateKey(
  file: StoredFile,
  recordedAt: Date | null,
): string {
  if (recordedAt) return recordedAt.toISOString().slice(0, 10);

  const modified = Date.parse(file.lastModified);
  return Number.isFinite(modified)
    ? new Date(modified).toISOString().slice(0, 10)
    : "";
}

interface SidebarProps {
  storage: StorageInfo | null;
  total: number;
  loading: boolean;
}

function Sidebar({ storage, total, loading }: SidebarProps) {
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

interface FileRowProps {
  file: StoredFile;
  index: number;
  selected: boolean;
  transcription?: TranscriptionRecord;
  onSelect: (key: string) => void;
}

function FileRow({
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

function LibrarySkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading recordings">
      <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="bg-surface p-4 sm:p-5">
            <div className="skeleton h-3 w-20" />
            <div className="skeleton mt-4 h-7 w-24" />
            <div className="skeleton mt-3 h-3 w-28" />
          </div>
        ))}
      </div>

      <div className="mt-6 overflow-hidden rounded-3xl border border-line bg-surface">
        <div className="border-b border-line p-4 sm:p-5">
          <div className="flex gap-3">
            <div className="skeleton h-11 flex-1" />
            <div className="skeleton hidden h-11 w-44 sm:block" />
          </div>
        </div>
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div
            key={item}
            className="flex items-center gap-4 border-b border-line px-4 py-4 last:border-b-0 sm:px-5"
          >
            <div className="skeleton size-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="skeleton h-3.5 w-2/5 min-w-32" />
              <div className="skeleton mt-2.5 h-3 w-1/4 min-w-24" />
            </div>
            <div className="skeleton hidden h-3 w-14 sm:block" />
            <div className="skeleton size-8 shrink-0 rounded-full" />
          </div>
        ))}
      </div>

      <span className="sr-only">Loading recordings from S3...</span>
    </div>
  );
}

interface ErrorPanelProps {
  error: ErrorInfo;
  onRetry: () => void;
  retrying: boolean;
}

function ErrorPanel({ error, onRetry, retrying }: ErrorPanelProps) {
  let hint = "Check the server logs and your S3 settings.";

  if (error.code === "CONFIG_MISSING") {
    hint =
      "Add the missing values to .env.local in the project root, then restart the dev server.";
  } else if (error.code === "CONFIG_INVALID") {
    hint = "Check S3_ENDPOINT in .env.local.";
  } else if (error.code === "ACCESS_DENIED" || error.code === "AUTH_FAILED") {
    hint = "Update the server credentials or IAM policy described in README.md.";
  } else if (
    error.code === "BUCKET_NOT_FOUND" ||
    error.code === "REGION_MISMATCH"
  ) {
    hint = "Check S3_BUCKET and S3_REGION in .env.local.";
  } else if (error.code === "UNREACHABLE") {
    hint = "Check S3_ENDPOINT, network access, and S3_REGION.";
  }

  return (
    <section
      aria-labelledby="library-error-title"
      className="mt-8 overflow-hidden rounded-3xl border border-line bg-surface"
    >
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:gap-6 sm:p-7">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-danger-soft text-danger">
          <CloudSlash size={24} weight="duotone" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-danger">
            Connection problem
          </p>
          <h2
            id="library-error-title"
            className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink"
          >
            Couldn&apos;t load the library
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            {error.message}
          </p>

          {error.missing && error.missing.length > 0 ? (
            <div className="mt-4">
              <p className="text-xs font-medium text-ink-soft">
                Missing environment variables
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {error.missing.map((name) => (
                  <li key={name}>
                    <code className="inline-flex rounded-lg border border-line bg-bg px-2 py-1 font-mono text-[11px] text-ink-soft">
                      {name}
                    </code>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="mt-3 text-xs leading-relaxed text-muted">{hint}</p>

          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-line bg-raised px-4 text-[13px] font-medium text-ink transition hover:border-line-strong disabled:cursor-wait disabled:opacity-65"
          >
            <ArrowClockwise
              size={15}
              weight="bold"
              aria-hidden="true"
              className={retrying ? "animate-spin" : ""}
            />
            {retrying ? "Checking..." : "Try again"}
          </button>
        </div>
      </div>
    </section>
  );
}

interface EmptyLibraryProps {
  storage: StorageInfo;
  onRefresh: () => void;
  refreshing: boolean;
}

function EmptyLibrary({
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

function NoMatches({ onClear }: { onClear: () => void }) {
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

export function LibraryApp() {
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [transcriptions, setTranscriptions] = useState<
    Record<string, TranscriptionRecord>
  >({});
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [query, setQuery] = useState("");
  const [collectorFilter, setCollectorFilter] = useState(ALL_COLLECTORS);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);

  const handleTranscriptionChange = useCallback(
    (record: TranscriptionRecord) => {
      setTranscriptions((current) => ({
        ...current,
        [record.key]: record,
      }));
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();

    async function loadLibrary() {
      try {
        const response = await fetch("/api/files", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new ApiFailure(parseErrorPayload(payload));
        }

        if (!isFilesResponse(payload)) {
          throw new Error("Invalid files response");
        }

        setFiles(payload.files);
        setTranscriptions(payload.transcriptions);
        setStorage(payload.storage);
        setFetchedAt(payload.fetchedAt);
        setError(null);
        setStatus("ready");
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(toErrorInfo(caught));
        setStatus("error");
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }

    void loadLibrary();

    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !searchRef.current
      ) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }

      if (selectedKey && window.matchMedia("(max-width: 1535px)").matches) {
        return;
      }

      event.preventDefault();
      searchRef.current.focus();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedKey]);

  useEffect(() => {
    if (!selectedKey) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        window.matchMedia("(max-width: 1535px)").matches
      ) {
        setSelectedKey(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedKey]);

  function refresh() {
    if (status === "loading" || refreshing) return;

    setRefreshing(true);

    if (status === "error") {
      setError(null);
      setStatus("loading");
    }

    setReloadKey((key) => key + 1);
  }

  function changeQuery(next: string) {
    setQuery(next);
    setPage(1);
  }

  function changeSort(next: SortKey) {
    setSort(next);
    setPage(1);
  }

  function changePageSize(next: PageSize) {
    setPageSize(next);
    setPage(1);
  }

  function changeCollectorFilter(next: string) {
    setCollectorFilter(next);
    setPage(1);
  }

  function changeFromDate(next: string) {
    setFromDate(next);
    setPage(1);
  }

  function changeToDate(next: string) {
    setToDate(next);
    setPage(1);
  }

  function clearSearch() {
    setQuery("");
    setPage(1);
  }

  function clearFilters() {
    setQuery("");
    setCollectorFilter(ALL_COLLECTORS);
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  const stats = useMemo(() => {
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
  }, [files]);

  const collectorOptions = useMemo(() => {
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
  }, [files]);

  const filteredFiles = useMemo(() => {
    const tokens = deferredQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return files.filter((file) => {
      const recording = parseRecording(file.name);
      const collectorName = collectorNameFromFolder(file.folder);

      if (
        collectorFilter !== ALL_COLLECTORS &&
        (collectorFilter === UNASSIGNED_COLLECTOR
          ? Boolean(collectorName)
          : collectorName !== collectorFilter)
      ) {
        return false;
      }

      const dateKey = recordingDateKey(file, recording.recordedAt);
      if (fromDate && (!dateKey || dateKey < fromDate)) return false;
      if (toDate && (!dateKey || dateKey > toDate)) return false;

      if (tokens.length === 0) return true;

      const haystack = [
        file.name,
        file.extension,
        collectorName ?? "",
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
  }, [collectorFilter, deferredQuery, files, fromDate, toDate]);

  const sortedFiles = useMemo(() => {
    const next = filteredFiles.map((file) => ({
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
  }, [filteredFiles, sort]);

  const totalPages = Math.max(1, Math.ceil(sortedFiles.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageFiles = sortedFiles.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const selectedFile = selectedKey
    ? (files.find((file) => file.key === selectedKey) ?? null)
    : null;
  const hasInspector = Boolean(
    status === "ready" && storage && selectedFile,
  );

  const startIndex =
    sortedFiles.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, sortedFiles.length);
  const hasActiveFilters =
    query.trim().length > 0 ||
    collectorFilter !== ALL_COLLECTORS ||
    Boolean(fromDate) ||
    Boolean(toDate);
  const isBusy = refreshing || status === "loading";

  const resultLabel =
    filteredFiles.length === files.length
      ? pluralize(files.length, "recording")
      : `${formatNumber(filteredFiles.length)} of ${pluralize(files.length, "recording")}`;

  const layoutColumns = hasInspector
    ? "lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[17.5rem_minmax(0,1fr)_26.5rem]"
    : "lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[17.5rem_minmax(0,1fr)]";

  return (
    <div className={`min-h-dvh lg:grid ${layoutColumns}`}>
      <Sidebar
        storage={storage}
        total={files.length}
        loading={status === "loading"}
      />

      <div className="min-w-0">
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

        <main className="mx-auto w-full max-w-[78rem] px-4 pb-20 sm:px-6 lg:px-8 lg:pb-16 xl:px-10">
          <header className="pt-7 sm:pt-10">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="flex items-center gap-2 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-accent">
                  <span aria-hidden="true" className="h-px w-5 bg-accent" />
                  S3 recording pipeline
                </p>
                <h1 className="mt-3 text-[2.15rem] font-semibold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[2.75rem]">
                  Call library
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
                  Browse, play, and download every call recording your phone
                  pipeline has stored in S3.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={refresh}
                  disabled={isBusy}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[13px] font-medium text-ink transition hover:border-line-strong hover:bg-raised disabled:cursor-wait disabled:opacity-65"
                >
                  <ArrowClockwise
                    size={15}
                    weight="bold"
                    aria-hidden="true"
                    className={isBusy ? "animate-spin" : ""}
                  />
                  {isBusy ? "Refreshing" : "Refresh"}
                </button>
                <div className="hidden lg:block">
                  <ThemeToggle />
                </div>
              </div>
            </div>
          </header>

          {status === "loading" ? <LibrarySkeleton /> : null}

          {status === "error" && error ? (
            <ErrorPanel
              error={error}
              onRetry={refresh}
              retrying={refreshing}
            />
          ) : null}

          {status === "ready" && storage ? (
            <>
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
                    {stats.latestUpload
                      ? formatRelative(stats.latestUpload)
                      : "None yet"}
                  </p>
                  <p
                    className="mt-2 text-[11px] leading-snug text-muted sm:text-xs"
                    title={
                      stats.latestUpload
                        ? formatDateTime(stats.latestUpload)
                        : undefined
                    }
                  >
                    {stats.latestUpload
                      ? formatDateTime(stats.latestUpload)
                      : "Waiting for first upload"}
                  </p>
                </div>
              </section>

              {files.length === 0 ? (
                <EmptyLibrary
                  storage={storage}
                  onRefresh={refresh}
                  refreshing={refreshing}
                />
              ) : (
                <section
                  aria-label="Stored recordings"
                  className="mt-6 overflow-hidden rounded-3xl border border-line bg-surface"
                >
                  <div className="border-b border-line p-4 sm:p-5">
                    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                      <div className="relative min-w-0 flex-1">
                        <MagnifyingGlass
                          size={17}
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint"
                        />
                        <input
                          ref={searchRef}
                          type="search"
                          value={query}
                          onChange={(event) => changeQuery(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              event.stopPropagation();
                              if (query) {
                                changeQuery("");
                              } else {
                                event.currentTarget.blur();
                              }
                            }
                          }}
                          placeholder="Search by user, name, or number..."
                          aria-label="Search recordings"
                          autoComplete="off"
                          spellCheck={false}
                          className="search-input h-11 w-full rounded-xl border border-line bg-bg pl-10 pr-11 text-sm text-ink placeholder:text-faint transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                        />
                        {query ? (
                          <button
                            type="button"
                            onClick={() => {
                              clearSearch();
                              searchRef.current?.focus();
                            }}
                            aria-label="Clear search"
                            className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-muted-surface hover:text-ink"
                          >
                            <X size={14} weight="bold" aria-hidden="true" />
                          </button>
                        ) : (
                          <kbd
                            aria-hidden="true"
                            className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-faint sm:block"
                          >
                            /
                          </kbd>
                        )}
                      </div>

                      <div className="relative lg:w-[12.5rem] lg:shrink-0">
                        <ArrowsDownUp
                          size={15}
                          weight="bold"
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                        />
                        <label htmlFor="file-sort" className="sr-only">
                          Sort recordings
                        </label>
                        <select
                          id="file-sort"
                          value={sort}
                          onChange={(event) =>
                            changeSort(event.target.value as SortKey)
                          }
                          className="h-11 w-full appearance-none rounded-xl border border-line bg-bg pl-9 pr-9 text-[13px] font-medium text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                        >
                          {SORT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <CaretDown
                          size={13}
                          weight="bold"
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end">
                      <div className="relative min-w-0 sm:w-[13rem]">
                        <label htmlFor="collector-filter" className="sr-only">
                          Filter by user
                        </label>
                        <select
                          id="collector-filter"
                          value={collectorFilter}
                          onChange={(event) =>
                            changeCollectorFilter(event.target.value)
                          }
                          className="h-10 w-full appearance-none rounded-xl border border-line bg-bg pl-3 pr-8 text-xs font-medium text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                        >
                          <option value={ALL_COLLECTORS}>All users</option>
                          {collectorOptions.names.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                          {collectorOptions.hasUnassigned ? (
                            <option value={UNASSIGNED_COLLECTOR}>
                              Unassigned
                            </option>
                          ) : null}
                        </select>
                        <CaretDown
                          size={12}
                          weight="bold"
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="from-date"
                          className="flex items-center gap-1.5 text-xs text-muted"
                        >
                          <span>From</span>
                          <input
                            id="from-date"
                            type="date"
                            value={fromDate}
                            max={toDate || undefined}
                            onChange={(event) =>
                              changeFromDate(event.target.value)
                            }
                            className="h-10 rounded-xl border border-line bg-bg px-2.5 text-xs text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                          />
                        </label>
                        <label
                          htmlFor="to-date"
                          className="flex items-center gap-1.5 text-xs text-muted"
                        >
                          <span>To</span>
                          <input
                            id="to-date"
                            type="date"
                            value={toDate}
                            min={fromDate || undefined}
                            onChange={(event) =>
                              changeToDate(event.target.value)
                            }
                            className="h-10 rounded-xl border border-line bg-bg px-2.5 text-xs text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <p
                        aria-live="polite"
                        className="min-w-0 truncate text-xs text-muted"
                      >
                        {resultLabel}
                      </p>

                      {hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-accent-hover"
                        >
                          <X size={12} weight="bold" aria-hidden="true" />
                          Clear filters
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {sortedFiles.length === 0 ? (
                    <NoMatches onClear={clearFilters} />
                  ) : (
                    <>
                      <ul className="divide-y divide-line">
                        {pageFiles.map((file, index) => (
                          <FileRow
                            key={file.key}
                            file={file}
                            index={index}
                            selected={selectedKey === file.key}
                            transcription={transcriptions[file.key]}
                            onSelect={setSelectedKey}
                          />
                        ))}
                      </ul>

                      <div className="flex flex-col gap-3 border-t border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <p className="min-w-0 truncate text-xs text-muted">
                            Showing{" "}
                            <span className="font-medium tabular-nums text-ink-soft">
                              {startIndex}–{endIndex}
                            </span>{" "}
                            of{" "}
                            <span className="font-medium tabular-nums text-ink-soft">
                              {formatNumber(sortedFiles.length)}
                            </span>
                          </p>

                          <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
                            <span>Per page</span>
                            <span className="relative">
                              <select
                                value={pageSize}
                                onChange={(event) =>
                                  changePageSize(
                                    Number(event.target.value) as PageSize,
                                  )
                                }
                                aria-label="Recordings per page"
                                className="h-8 appearance-none rounded-lg border border-line bg-bg pl-2.5 pr-7 text-xs font-medium text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                              >
                                {PAGE_SIZE_OPTIONS.map((option) => (
                                  <option key={option} value={option}>
                                    {option}
                                  </option>
                                ))}
                              </select>
                              <CaretDown
                                size={11}
                                weight="bold"
                                aria-hidden="true"
                                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
                              />
                            </span>
                          </label>
                        </div>

                        {totalPages > 1 ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPage(Math.max(1, currentPage - 1))
                              }
                              disabled={currentPage <= 1}
                              aria-label="Previous page"
                              className="grid size-8 place-items-center rounded-lg border border-line bg-bg text-ink-soft transition hover:border-line-strong hover:bg-raised disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <CaretLeft
                                size={14}
                                weight="bold"
                                aria-hidden="true"
                              />
                            </button>
                            <span
                              aria-live="polite"
                              className="min-w-[5.25rem] text-center font-mono text-[11px] tabular-nums text-muted"
                            >
                              Page {currentPage} of {totalPages}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPage(Math.min(totalPages, currentPage + 1))
                              }
                              disabled={currentPage >= totalPages}
                              aria-label="Next page"
                              className="grid size-8 place-items-center rounded-lg border border-line bg-bg text-ink-soft transition hover:border-line-strong hover:bg-raised disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <CaretRight
                                size={14}
                                weight="bold"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </>
                  )}
                </section>
              )}

              {fetchedAt ? (
                <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-faint">
                  <p className="flex items-center gap-1.5">
                    <ShieldCheck size={13} aria-hidden="true" />
                    Signed previews expire after 15 minutes.
                  </p>
                  <p title={formatDateTime(fetchedAt)}>
                    Last synced {formatRelative(fetchedAt)}
                  </p>
                </footer>
              ) : null}
            </>
          ) : null}
        </main>
      </div>

      {status === "ready" && selectedFile && storage ? (
        <FileInspector
          key={selectedFile.key}
          file={selectedFile}
          storage={storage}
          transcription={transcriptions[selectedFile.key] ?? null}
          onTranscriptionChange={handleTranscriptionChange}
          onClose={() => setSelectedKey(null)}
        />
      ) : null}
    </div>
  );
}
