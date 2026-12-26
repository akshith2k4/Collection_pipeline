"use client";

import {
  ArrowSquareOut,
  Check,
  CircleNotch,
  Copy,
  DownloadSimple,
  ShieldCheck,
  WarningCircle,
  Waveform,
  X,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { AudioPlayer } from "@/components/audio-player";
import {
  formatBytes,
  formatDateTime,
  formatRelative,
  formatStorageClass,
} from "@/lib/format";
import {
  formatRecordingDateTime,
  parseRecording,
} from "@/lib/recording";
import { isTranscriptionRecord } from "@/lib/transcription/records";
import type {
  StorageInfo,
  StoredFile,
  TranscriptionRecord,
} from "@/lib/types";

const TRANSCRIPTION_POLL_MS = 4000;

function readApiMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const error = (payload as { error?: unknown }).error;
  if (!error || typeof error !== "object") return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && message ? message : null;
}

function readSignedUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const url = (payload as { url?: unknown }).url;
  return typeof url === "string" && url ? url : null;
}

function readTranscription(payload: unknown): TranscriptionRecord | null {
  if (!payload || typeof payload !== "object") return null;
  const candidate = (payload as { transcription?: unknown }).transcription;
  return isTranscriptionRecord(candidate) ? candidate : null;
}

interface MetaRowProps {
  label: string;
  children: ReactNode;
}

function MetaRow({ label, children }: MetaRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 px-3.5 py-3">
      <dt className="shrink-0 text-xs text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-xs font-medium text-ink-soft">
        {children}
      </dd>
    </div>
  );
}

interface FileInspectorProps {
  file: StoredFile;
  storage: StorageInfo;
  transcription: TranscriptionRecord | null;
  onTranscriptionChange: (record: TranscriptionRecord) => void;
  onClose: () => void;
}

export function FileInspector({
  file,
  storage,
  transcription,
  onTranscriptionChange,
  onClose,
}: FileInspectorProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recording = parseRecording(file.name);
  const recordedAtLabel = recording.recordedAt
    ? formatRecordingDateTime(recording.recordedAt)
    : null;

  const [previewStatus, setPreviewStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewAttempt, setPreviewAttempt] = useState(0);

  const [downloadState, setDownloadState] = useState<
    "idle" | "loading" | "error"
  >("idle");
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );

  const [transcriptionSubmitting, setTranscriptionSubmitting] = useState(false);
  const [transcriptionRequestError, setTranscriptionRequestError] = useState<
    string | null
  >(null);
  const transcriptionActive =
    transcription?.status === "pending" ||
    transcription?.status === "processing";

  useEffect(() => {
    if (!window.matchMedia("(max-width: 1535px)").matches) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab") return;

      const root = dialogRef.current;
      if (!root) return;

      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || active === root || !root.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !root.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPreview() {
      try {
        const response = await fetch("/api/file-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: file.key,
            disposition: "inline",
          }),
          cache: "no-store",
          signal: controller.signal,
        });
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(
            readApiMessage(payload) ??
              "The preview link could not be created.",
          );
        }

        const url = readSignedUrl(payload);
        if (!url) {
          throw new Error("The preview link could not be created.");
        }

        setPreviewUrl(url);
        setPreviewError(null);
        setPreviewStatus("ready");
      } catch (error) {
        if (controller.signal.aborted) return;

        setPreviewError(
          error instanceof Error
            ? error.message
            : "The preview could not be prepared.",
        );
        setPreviewStatus("error");
      }
    }

    void loadPreview();

    return () => controller.abort();
  }, [file.key, previewAttempt]);

  useEffect(() => {
    if (!transcriptionActive) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll() {
      try {
        const response = await fetch(
          `/api/transcriptions?key=${encodeURIComponent(file.key)}`,
          { cache: "no-store", signal: controller.signal },
        );
        const payload: unknown = await response.json().catch(() => null);

        if (controller.signal.aborted) return;

        if (!response.ok) {
          setTranscriptionRequestError(
            readApiMessage(payload) ??
              "Could not refresh the transcription status.",
          );
        } else {
          const record = readTranscription(payload);
          if (!record) {
            setTranscriptionRequestError(
              "The transcription status response was unexpected.",
            );
          } else {
            setTranscriptionRequestError(null);
            onTranscriptionChange(record);
          }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setTranscriptionRequestError(
          error instanceof Error && error.name === "TimeoutError"
            ? "The transcription status check timed out. Retrying..."
            : "Could not refresh the transcription status. Retrying...",
        );
      } finally {
        if (!controller.signal.aborted) {
          timer = setTimeout(() => {
            void poll();
          }, TRANSCRIPTION_POLL_MS);
        }
      }
    }

    timer = setTimeout(() => {
      void poll();
    }, TRANSCRIPTION_POLL_MS);

    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [file.key, onTranscriptionChange, transcriptionActive]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  function retryPreview() {
    setPreviewError(null);
    setPreviewUrl(null);
    setPreviewStatus("loading");
    setPreviewAttempt((attempt) => attempt + 1);
  }

  async function downloadFile() {
    if (downloadState === "loading") return;

    setDownloadState("loading");
    setDownloadError(null);

    try {
      const response = await fetch("/api/file-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: file.key,
          disposition: "attachment",
        }),
        cache: "no-store",
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          readApiMessage(payload) ?? "The download link could not be created.",
        );
      }

      const url = readSignedUrl(payload);
      if (!url) {
        throw new Error("The download link could not be created.");
      }

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.rel = "noopener noreferrer";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setDownloadState("idle");
    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : "The download could not be started.",
      );
      setDownloadState("error");
    }
  }

  async function transcribeRecording(force: boolean) {
    if (transcriptionSubmitting || transcriptionActive) return;

    setTranscriptionSubmitting(true);
    setTranscriptionRequestError(null);

    try {
      const response = await fetch("/api/transcriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: file.key, ...(force ? { force } : {}) }),
        cache: "no-store",
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          readApiMessage(payload) ??
            "The transcription could not be started.",
        );
      }

      const record = readTranscription(payload);
      if (!record) {
        throw new Error("The transcription response was unexpected.");
      }

      setTranscriptionRequestError(null);
      onTranscriptionChange(record);
    } catch (error) {
      setTranscriptionRequestError(
        error instanceof Error
          ? error.message
          : "The transcription could not be started.",
      );
    } finally {
      setTranscriptionSubmitting(false);
    }
  }

  async function copyLocation() {
    try {
      await navigator.clipboard.writeText(
        `s3://${storage.bucket}/${file.key}`,
      );
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }

    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyState("idle"), 2200);
  }

  let preview: ReactNode;

  if (previewStatus === "loading") {
    preview = (
      <div
        role="status"
        aria-busy="true"
        className="flex h-44 flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-bg"
      >
        <CircleNotch
          size={22}
          className="animate-spin text-accent"
          aria-hidden="true"
        />
        <p className="text-xs font-medium text-muted">
          Preparing secure audio...
        </p>
      </div>
    );
  } else if (previewStatus === "error" || !previewUrl) {
    preview = (
      <div className="rounded-2xl border border-danger/25 bg-danger-soft p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-danger">
            <WarningCircle size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">
              Preview unavailable
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {previewError ?? "The preview could not be prepared."}
            </p>
            <button
              type="button"
              onClick={retryPreview}
              className="mt-3 inline-flex h-8 items-center rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink transition hover:border-line-strong"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  } else {
    preview = (
      <AudioPlayer key={previewUrl} src={previewUrl} title={recording.title} />
    );
  }

  const canOpen = previewStatus === "ready" && Boolean(previewUrl);
  const typeLabel = `${file.extension} · Audio recording`;
  const location = `s3://${storage.bucket}/${file.key}`;

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="drawer-backdrop fixed inset-0 z-40 cursor-default bg-black/45 backdrop-blur-[2px] 2xl:hidden"
      />

      <aside
        ref={dialogRef}
        tabIndex={-1}
        aria-label="Recording details"
        className="inspector-shell fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-[27rem] flex-col overflow-hidden border-l border-line bg-surface shadow-[var(--shadow)] outline-none 2xl:sticky 2xl:inset-auto 2xl:top-0 2xl:z-auto 2xl:h-dvh 2xl:w-[26.5rem] 2xl:max-w-none 2xl:self-start 2xl:shadow-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-accent">
              Recording details
            </p>
            <h2 className="mt-1.5 break-words text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink [overflow-wrap:anywhere]">
              {recording.title}
            </h2>
            {recording.contactName && recording.phoneNumber ? (
              <p className="mt-1 font-mono text-[11px] text-muted">
                {recording.phoneNumber}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recording details"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-bg text-muted transition hover:border-line-strong hover:bg-raised hover:text-ink"
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="space-y-5">
            {preview}

            <div>
              <div
                className={`grid gap-2 ${
                  canOpen ? "grid-cols-2" : "grid-cols-1"
                }`}
              >
                <button
                  type="button"
                  onClick={() => void downloadFile()}
                  disabled={downloadState === "loading"}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-accent px-3 text-[13px] font-semibold text-on-accent transition hover:bg-accent-hover disabled:cursor-wait disabled:opacity-70"
                >
                  {downloadState === "loading" ? (
                    <CircleNotch
                      size={17}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <DownloadSimple
                      size={17}
                      weight="bold"
                      aria-hidden="true"
                    />
                  )}
                  {downloadState === "loading"
                    ? "Preparing..."
                    : "Download"}
                </button>

                {canOpen && previewUrl ? (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 text-xs font-medium text-ink-soft transition hover:border-line-strong hover:bg-raised hover:text-ink"
                  >
                    <ArrowSquareOut
                      size={15}
                      weight="bold"
                      aria-hidden="true"
                    />
                    Open in new tab
                  </a>
                ) : null}
              </div>

              {downloadError ? (
                <p
                  role="alert"
                  className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-danger"
                >
                  <WarningCircle
                    size={15}
                    className="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {downloadError}
                </p>
              ) : null}
            </div>

            <section
              aria-label="Transcription"
              className="rounded-2xl border border-line bg-bg p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                    Transcription
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                    {transcription?.status === "pending"
                      ? "Waiting for the transcription job to start."
                      : transcription?.status === "processing"
                        ? "Transcribing this recording. Longer calls can take a few minutes."
                        : transcription?.status === "completed"
                          ? "Transcript ready."
                          : transcription?.status === "failed"
                            ? "The last transcription attempt failed."
                            : "Generate a transcript for this recording."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void transcribeRecording(
                      transcription?.status === "completed",
                    )
                  }
                  disabled={transcriptionSubmitting || transcriptionActive}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-3 text-xs font-semibold text-on-accent transition hover:bg-accent-hover disabled:cursor-wait disabled:opacity-65"
                >
                  {transcriptionSubmitting || transcriptionActive ? (
                    <CircleNotch
                      size={14}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Waveform size={14} weight="bold" aria-hidden="true" />
                  )}
                  {transcriptionSubmitting
                    ? "Starting..."
                    : transcriptionActive
                      ? "Transcribing..."
                      : transcription?.status === "completed"
                        ? "Transcribe again"
                        : transcription?.status === "failed"
                          ? "Try again"
                          : "Transcribe"}
                </button>
              </div>

              {transcriptionRequestError ? (
                <p
                  role="alert"
                  className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-danger"
                >
                  <WarningCircle
                    size={15}
                    className="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {transcriptionRequestError}
                </p>
              ) : null}

              {transcription?.status === "failed" &&
              transcription.errorMessage ? (
                <p
                  role="alert"
                  className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-danger"
                >
                  <WarningCircle
                    size={15}
                    className="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {transcription.errorMessage}
                </p>
              ) : null}

              {transcription?.status === "completed" ? (
                <>
                  <div className="mt-3 border-t border-line pt-3">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink [overflow-wrap:anywhere]">
                      {transcription.transcript?.trim()
                        ? transcription.transcript
                        : "No speech detected in this recording."}
                    </p>
                  </div>
                  <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
                    {transcription.provider} · {transcription.model}
                    {transcription.languageCode
                      ? ` · ${transcription.languageCode}`
                      : ""}
                  </p>
                  {transcription.completedAt ? (
                    <p className="mt-1 text-[11px] text-faint">
                      Completed {formatRelative(transcription.completedAt)}
                    </p>
                  ) : null}
                </>
              ) : null}
            </section>

            <section aria-label="Recording metadata">
              <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                Details
              </h3>
              <dl className="mt-2.5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg">
                {recordedAtLabel ? (
                  <MetaRow label="Call time">{recordedAtLabel}</MetaRow>
                ) : null}
                <MetaRow label="File type">{typeLabel}</MetaRow>
                <MetaRow label="Size">{formatBytes(file.size)}</MetaRow>
                <MetaRow label="Uploaded">
                  <span className="block">
                    {formatDateTime(file.lastModified)}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-normal text-muted">
                    {formatRelative(file.lastModified)}
                  </span>
                </MetaRow>
                <MetaRow label="Original file">
                  <span className="break-all font-mono text-[11px] font-normal text-ink-soft">
                    {file.name}
                  </span>
                </MetaRow>
                <MetaRow label="Folder">
                  <span className="break-all font-mono text-[11px] font-normal text-ink-soft">
                    {file.folder || "Bucket root"}
                  </span>
                </MetaRow>
                <MetaRow label="Storage class">
                  {formatStorageClass(file.storageClass)}
                </MetaRow>
                <MetaRow label="Region">{storage.region}</MetaRow>
              </dl>
            </section>

            <section aria-label="S3 location">
              <div className="rounded-2xl border border-line bg-bg p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                    S3 location
                  </h3>
                  <button
                    type="button"
                    onClick={() => void copyLocation()}
                    aria-label="Copy S3 location"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-soft transition hover:border-line-strong hover:text-ink"
                  >
                    {copyState === "copied" ? (
                      <Check
                        size={13}
                        weight="bold"
                        className="text-success"
                        aria-hidden="true"
                      />
                    ) : copyState === "error" ? (
                      <WarningCircle
                        size={13}
                        className="text-danger"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy size={13} aria-hidden="true" />
                    )}
                    <span aria-live="polite">
                      {copyState === "copied"
                        ? "Copied"
                        : copyState === "error"
                          ? "Copy failed"
                          : "Copy"}
                    </span>
                  </button>
                </div>
                <code className="mt-2 block break-all font-mono text-[11px] leading-relaxed text-ink-soft">
                  {location}
                </code>
              </div>
            </section>

            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-faint">
              <ShieldCheck
                size={15}
                className="mt-px shrink-0 text-muted"
                aria-hidden="true"
              />
              Previews and links are signed on the server and expire after 15
              minutes. Reload the preview if a link expires.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
