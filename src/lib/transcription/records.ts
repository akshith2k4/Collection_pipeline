import type {
  TranscriptionRecord,
  TranscriptionStatus,
} from "@/lib/types";

const STATUSES: ReadonlySet<string> = new Set<TranscriptionStatus>([
  "pending",
  "processing",
  "completed",
  "failed",
]);

export function isTranscriptionRecord(
  value: unknown,
): value is TranscriptionRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record.key === "string" &&
    typeof record.status === "string" &&
    STATUSES.has(record.status) &&
    typeof record.provider === "string" &&
    typeof record.model === "string" &&
    (record.languageCode === null || typeof record.languageCode === "string") &&
    (record.transcript === null || typeof record.transcript === "string") &&
    (record.errorMessage === null || typeof record.errorMessage === "string") &&
    typeof record.createdAt === "string" &&
    typeof record.updatedAt === "string" &&
    (record.completedAt === null || typeof record.completedAt === "string")
  );
}

export function isTranscriptionsMap(
  value: unknown,
): value is Record<string, TranscriptionRecord> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  return Object.values(value).every(isTranscriptionRecord);
}
