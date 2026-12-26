import "server-only";

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

import type {
  ProviderPollResult,
  ProviderStartResult,
} from "@/lib/transcription/types";
import type { TranscriptionRecord, TranscriptionStatus } from "@/lib/types";

export class DatabaseError extends Error {
  readonly code: string;
  readonly status: number;
  readonly missing?: string[];

  constructor(code: string, message: string, status: number, missing?: string[]) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
    this.status = status;
    this.missing = missing;
  }
}

interface DbTranscriptionRow {
  s3_key: string;
  status: string;
  provider: string;
  model: string;
  language_code: string | null;
  transcript: string | null;
  provider_job_id: string | null;
  error_message: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  completed_at: string | Date | null;
}

export interface StoredTranscription extends TranscriptionRecord {
  providerJobId: string | null;
}

type SqlClient = NeonQueryFunction<false, false>;

let cachedUrl = "";
let cachedSql: SqlClient | null = null;

function readDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    throw new DatabaseError(
      "DATABASE_CONFIG_MISSING",
      "The transcription database is not configured. Add DATABASE_URL to the server environment.",
      503,
      ["DATABASE_URL"],
    );
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new DatabaseError(
      "DATABASE_CONFIG_INVALID",
      "DATABASE_URL must be a valid PostgreSQL connection URL.",
      503,
    );
  }

  return raw;
}

function getSql(): SqlClient {
  const url = readDatabaseUrl();
  if (!cachedSql || cachedUrl !== url) {
    cachedSql = neon(url);
    cachedUrl = url;
  }
  return cachedSql;
}

function toDatabaseError(error: unknown): DatabaseError {
  if (error instanceof DatabaseError) return error;

  const candidate = error as {
    code?: string;
    message?: string;
    name?: string;
    sourceError?: { code?: string };
  };
  const code = candidate?.code ?? candidate?.sourceError?.code ?? "";
  const message = candidate?.message ?? "";

  if (code === "42P01") {
    return new DatabaseError(
      "DATABASE_NOT_MIGRATED",
      "The transcription table is missing. Run npm run db:migrate.",
      503,
    );
  }

  if (["28P01", "28000", "3D000", "42501"].includes(code)) {
    return new DatabaseError(
      "DATABASE_AUTH_FAILED",
      "Neon rejected the database connection. Check DATABASE_URL.",
      502,
    );
  }

  if (
    ["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "EAI_AGAIN", "ECONNRESET"].includes(
      code,
    ) ||
    message.toLowerCase().includes("fetch failed")
  ) {
    return new DatabaseError(
      "DATABASE_UNREACHABLE",
      "Could not reach Neon. Check network access and DATABASE_URL.",
      502,
    );
  }

  return new DatabaseError(
    "DATABASE_ERROR",
    "Neon could not complete the database request. Check DATABASE_URL and the server logs.",
    503,
  );
}

async function withDatabase<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw toDatabaseError(error);
  }
}

function toIso(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

function toIsoOrNull(value: string | Date | null): string | null {
  return value === null ? null : toIso(value);
}

function readStatus(status: string): TranscriptionStatus {
  if (
    status === "pending" ||
    status === "processing" ||
    status === "completed" ||
    status === "failed"
  ) {
    return status;
  }

  throw new DatabaseError(
    "DATABASE_ERROR",
    "The transcription database returned an unknown status.",
    503,
  );
}

function toStoredTranscription(row: DbTranscriptionRow): StoredTranscription {
  return {
    key: row.s3_key,
    status: readStatus(row.status),
    provider: row.provider,
    model: row.model,
    languageCode: row.language_code,
    transcript: row.transcript,
    providerJobId: row.provider_job_id,
    errorMessage: row.error_message,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    completedAt: toIsoOrNull(row.completed_at),
  };
}

export function toPublicTranscription(
  transcription: StoredTranscription,
): TranscriptionRecord {
  return {
    key: transcription.key,
    status: transcription.status,
    provider: transcription.provider,
    model: transcription.model,
    languageCode: transcription.languageCode,
    transcript: transcription.transcript,
    errorMessage: transcription.errorMessage,
    createdAt: transcription.createdAt,
    updatedAt: transcription.updatedAt,
    completedAt: transcription.completedAt,
  };
}

export async function listTranscriptions(): Promise<
  Record<string, TranscriptionRecord>
> {
  const sql = getSql();
  const rows: DbTranscriptionRow[] = await withDatabase(
    async () =>
      (await sql`
        SELECT
          s3_key, status, provider, model, language_code, transcript,
          provider_job_id, error_message, created_at, updated_at, completed_at
        FROM transcriptions
        ORDER BY updated_at DESC
      `) as DbTranscriptionRow[],
  );

  const result: Record<string, TranscriptionRecord> = {};
  for (const row of rows) {
    const transcription = toStoredTranscription(row);
    result[transcription.key] = toPublicTranscription(transcription);
  }
  return result;
}

export async function getTranscription(
  key: string,
): Promise<StoredTranscription | null> {
  const sql = getSql();
  const rows: DbTranscriptionRow[] = await withDatabase(
    async () =>
      (await sql`
        SELECT
          s3_key, status, provider, model, language_code, transcript,
          provider_job_id, error_message, created_at, updated_at, completed_at
        FROM transcriptions
        WHERE s3_key = ${key}
        LIMIT 1
      `) as DbTranscriptionRow[],
  );

  return rows[0] ? toStoredTranscription(rows[0]) : null;
}

export async function upsertTranscriptionStart(input: {
  key: string;
  provider: string;
  model: string;
  result: ProviderStartResult;
}): Promise<StoredTranscription> {
  const result = input.result;
  const completed = result.status === "completed";
  const status = result.status;
  const transcript = completed ? result.transcript : null;
  const languageCode = completed ? result.languageCode : null;
  const providerJobId = completed ? null : result.providerJobId;
  const completedAt = completed ? new Date().toISOString() : null;
  const sql = getSql();

  const rows: DbTranscriptionRow[] = await withDatabase(
    async () =>
      (await sql`
        INSERT INTO transcriptions (
          s3_key, status, provider, model, language_code, transcript,
          provider_job_id, error_message, completed_at, created_at, updated_at
        )
        VALUES (
          ${input.key}, ${status}, ${input.provider}, ${input.model},
          ${languageCode}, ${transcript}, ${providerJobId}, NULL,
          ${completedAt}, now(), now()
        )
        ON CONFLICT (s3_key) DO UPDATE SET
          status = EXCLUDED.status,
          provider = EXCLUDED.provider,
          model = EXCLUDED.model,
          language_code = EXCLUDED.language_code,
          transcript = EXCLUDED.transcript,
          provider_job_id = EXCLUDED.provider_job_id,
          error_message = NULL,
          completed_at = EXCLUDED.completed_at,
          updated_at = now()
        RETURNING
          s3_key, status, provider, model, language_code, transcript,
          provider_job_id, error_message, created_at, updated_at, completed_at
      `) as DbTranscriptionRow[],
  );

  return toStoredTranscription(rows[0]);
}

export async function updateTranscriptionResult(
  key: string,
  result: ProviderPollResult,
): Promise<StoredTranscription | null> {
  const sql = getSql();
  let rows: DbTranscriptionRow[];

  if (result.status === "failed") {
    rows = await withDatabase(
      async () =>
        (await sql`
          UPDATE transcriptions
          SET
            status = 'failed',
            transcript = NULL,
            language_code = NULL,
            error_message = ${result.errorMessage},
            completed_at = NULL,
            updated_at = now()
          WHERE s3_key = ${key} AND status IN ('pending', 'processing')
          RETURNING
            s3_key, status, provider, model, language_code, transcript,
            provider_job_id, error_message, created_at, updated_at, completed_at
        `) as DbTranscriptionRow[],
    );
  } else if (result.status === "completed") {
    rows = await withDatabase(
      async () =>
        (await sql`
          UPDATE transcriptions
          SET
            status = 'completed',
            transcript = ${result.transcript},
            language_code = ${result.languageCode},
            error_message = NULL,
            completed_at = now(),
            updated_at = now()
          WHERE s3_key = ${key} AND status IN ('pending', 'processing')
          RETURNING
            s3_key, status, provider, model, language_code, transcript,
            provider_job_id, error_message, created_at, updated_at, completed_at
        `) as DbTranscriptionRow[],
    );
  } else {
    const activeStatus = result.status;
    rows = await withDatabase(
      async () =>
        (await sql`
          UPDATE transcriptions
          SET status = ${activeStatus}, updated_at = now()
          WHERE s3_key = ${key} AND status IN ('pending', 'processing')
          RETURNING
            s3_key, status, provider, model, language_code, transcript,
            provider_job_id, error_message, created_at, updated_at, completed_at
        `) as DbTranscriptionRow[],
    );
  }

  return rows[0] ? toStoredTranscription(rows[0]) : null;
}
