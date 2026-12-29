import { isTranscriptionsMap } from "@/lib/transcription/records";
import type { FilesResponse, StoredFile } from "@/lib/types";

export interface ErrorInfo {
  message: string;
  code?: string;
  missing?: string[];
}

export class ApiFailure extends Error {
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

export function toErrorInfo(error: unknown): ErrorInfo {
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

export async function fetchLibraryFiles(
  signal: AbortSignal,
): Promise<FilesResponse> {
  const response = await fetch("/api/files", {
    cache: "no-store",
    signal,
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiFailure(parseErrorPayload(payload));
  }

  if (!isFilesResponse(payload)) {
    throw new Error("Invalid files response");
  }

  return payload;
}
