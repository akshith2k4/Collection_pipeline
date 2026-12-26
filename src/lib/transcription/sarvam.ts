import "server-only";

import {
  SarvamAIClient,
  SarvamAIError,
  SarvamAITimeoutError,
  type SarvamAI,
} from "sarvamai";

import { TranscriptionError } from "@/lib/transcription/errors";
import type {
  ProviderAudioInput,
  ProviderPollResult,
  ProviderStartResult,
  TranscriptionProvider,
} from "@/lib/transcription/types";

const DEFAULT_MODEL = "saaras:v4";
const DEFAULT_LANGUAGE_CODE = "unknown";
const TRANSFER_TIMEOUT_MS = 120_000;

interface SarvamConfig {
  apiKey: string;
  model: string;
  languageCode: string;
}

function readConfig(): SarvamConfig {
  const apiKey = process.env.SARVAM_API_KEY?.trim() ?? "";
  if (!apiKey) {
    throw new TranscriptionError(
      "PROVIDER_CONFIG_MISSING",
      "Sarvam is not configured. Add SARVAM_API_KEY to the server environment.",
      503,
      ["SARVAM_API_KEY"],
    );
  }

  return {
    apiKey,
    model: process.env.SARVAM_STT_MODEL?.trim() || DEFAULT_MODEL,
    languageCode:
      process.env.SARVAM_STT_LANGUAGE_CODE?.trim() || DEFAULT_LANGUAGE_CODE,
  };
}

function createClient(config: SarvamConfig): SarvamAIClient {
  return new SarvamAIClient({
    apiSubscriptionKey: config.apiKey,
    maxRetries: 0,
    timeoutInSeconds: 60,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readProviderMessage(body: unknown): string | null {
  let candidate: unknown = body;
  if (typeof body === "string") {
    try {
      candidate = JSON.parse(body);
    } catch {
      const text = body.trim();
      return text ? text.slice(0, 240) : null;
    }
  }

  if (!isRecord(candidate)) return null;
  const nested = candidate.error;
  if (isRecord(nested) && typeof nested.message === "string") {
    return nested.message.trim().slice(0, 240) || null;
  }
  if (typeof candidate.message === "string") {
    return candidate.message.trim().slice(0, 240) || null;
  }
  if (typeof candidate.detail === "string") {
    return candidate.detail.trim().slice(0, 240) || null;
  }
  return null;
}

function mapSarvamError(error: unknown, action: string): TranscriptionError {
  if (error instanceof TranscriptionError) return error;

  if (error instanceof SarvamAITimeoutError) {
    return new TranscriptionError(
      "PROVIDER_TIMEOUT",
      `Sarvam timed out while trying to ${action}. Try again.`,
      504,
    );
  }

  if (error instanceof SarvamAIError) {
    const status = error.statusCode;
    const providerMessage = readProviderMessage(error.body);

    if (status === 401 || status === 403) {
      return new TranscriptionError(
        "PROVIDER_AUTH_FAILED",
        "Sarvam rejected the API key. Check SARVAM_API_KEY.",
        502,
      );
    }

    if (status === 402) {
      return new TranscriptionError(
        "PROVIDER_QUOTA_EXCEEDED",
        "Sarvam credits are exhausted. Add credits or configure another provider.",
        502,
      );
    }

    if (status === 429) {
      return new TranscriptionError(
        "PROVIDER_RATE_LIMITED",
        "Sarvam rate-limited the request. Wait a moment and try again.",
        503,
      );
    }

    if (status === 400 || status === 422) {
      return new TranscriptionError(
        "PROVIDER_REJECTED",
        providerMessage
          ? `Sarvam rejected the transcription request: ${providerMessage}`
          : "Sarvam rejected the transcription request. Check the model, language, and audio format.",
        502,
      );
    }

    return new TranscriptionError(
      "PROVIDER_REQUEST_FAILED",
      `Sarvam could not ${action}. Try again.`,
      502,
    );
  }

  if (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  ) {
    return new TranscriptionError(
      "PROVIDER_TIMEOUT",
      `Sarvam timed out while trying to ${action}. Try again.`,
      504,
    );
  }

  return new TranscriptionError(
    "PROVIDER_REQUEST_FAILED",
    `Sarvam could not ${action}. Try again.`,
    502,
  );
}

function signedUrlFor(
  urls: Record<string, SarvamAI.FileSignedUrlDetails> | undefined,
  preferredName: string,
  missingMessage: string,
): string {
  const entries = Object.entries(urls ?? {}).flatMap(([name, details]) => {
    const url = details?.file_url;
    return typeof url === "string" && url ? [[name, url] as const] : [];
  });

  const exact = entries.find(([name]) => name === preferredName);
  const partial = entries.find(
    ([name]) =>
      name.endsWith(preferredName) ||
      preferredName.endsWith(name) ||
      name.includes(preferredName),
  );
  const chosen = exact?.[1] ?? partial?.[1] ?? entries[0]?.[1];

  if (!chosen) {
    throw new TranscriptionError(
      "PROVIDER_BAD_RESPONSE",
      missingMessage,
      502,
    );
  }

  try {
    const parsed = new URL(chosen);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new TranscriptionError(
      "PROVIDER_BAD_RESPONSE",
      missingMessage,
      502,
    );
  }

  return chosen;
}

function uploadFileName(originalName: string): string {
  const dot = originalName.lastIndexOf(".");
  const extension =
    dot > 0 ? originalName.slice(dot + 1).trim().toLowerCase() : "audio";
  return `recording.${extension || "audio"}`;
}

async function uploadAudio(
  uploadUrl: string,
  input: ProviderAudioInput,
): Promise<void> {
  const uploadBody = new Uint8Array(input.audio.byteLength);
  uploadBody.set(input.audio);

  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": input.contentType,
      "x-ms-blob-type": "BlockBlob",
    },
    body: uploadBody,
    signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new TranscriptionError(
      "PROVIDER_UPLOAD_FAILED",
      `Sarvam rejected the audio upload (HTTP ${response.status}).`,
      502,
    );
  }
}

function readLanguageCode(record: Record<string, unknown>): string | null {
  if (typeof record.language_code === "string" && record.language_code.trim()) {
    return record.language_code.trim();
  }
  if (typeof record.language === "string" && record.language.trim()) {
    return record.language.trim();
  }
  return null;
}

function readTranscriptRecord(
  record: Record<string, unknown>,
): { transcript: string; languageCode: string | null } | null {
  if (typeof record.transcript === "string") {
    return {
      transcript: record.transcript,
      languageCode: readLanguageCode(record),
    };
  }

  for (const key of ["output", "result", "data", "transcription"]) {
    const nested = record[key];
    if (Array.isArray(nested)) {
      const parsed = parseTranscriptPayload(nested);
      if (parsed) return parsed;
    } else if (isRecord(nested)) {
      const parsed = readTranscriptRecord(nested);
      if (parsed) return parsed;
    }
  }

  return null;
}

function parseTranscriptPayload(
  payload: unknown,
): { transcript: string; languageCode: string | null } | null {
  const candidates = Array.isArray(payload) ? payload : [payload];

  for (const candidate of candidates) {
    if (!isRecord(candidate)) continue;
    const parsed = readTranscriptRecord(candidate);
    if (parsed) return parsed;
  }

  return null;
}

function outputFileNames(status: SarvamAI.JobStatusResponse): string[] {
  const names = (status.job_details ?? []).flatMap((detail) =>
    (detail.outputs ?? [])
      .map((output) => output.file_name)
      .filter((name): name is string => Boolean(name)),
  );
  return [...new Set(names)];
}

function failureMessage(status: SarvamAI.JobStatusResponse): string {
  const message = status.error_message?.trim();
  if (message) return message;

  const detailMessage = (status.job_details ?? [])
    .map((detail) => detail.error_message?.trim())
    .filter((value): value is string => Boolean(value))
    .join(" ");
  return detailMessage || "Sarvam could not transcribe this recording.";
}

async function downloadTranscript(
  client: SarvamAIClient,
  jobId: string,
  status: SarvamAI.JobStatusResponse,
): Promise<{ transcript: string; languageCode: string | null } | null> {
  const outputs = outputFileNames(status);
  if (outputs.length === 0) return null;

  const jsonOutputs = outputs.filter((name) =>
    name.toLowerCase().endsWith(".json"),
  );
  const files = jsonOutputs.length > 0 ? jsonOutputs : outputs;
  const links = await client.speechToTextJob.getDownloadLinks({
    job_id: jobId,
    files,
  });

  const transcripts: string[] = [];
  let languageCode: string | null = null;

  for (const file of files) {
    const downloadUrl = signedUrlFor(
      links.download_urls,
      file,
      "Sarvam did not return a download URL for the transcript.",
    );
    const response = await fetch(downloadUrl, {
      signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new TranscriptionError(
        "PROVIDER_DOWNLOAD_FAILED",
        `Sarvam could not provide the transcript output (HTTP ${response.status}).`,
        502,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new TranscriptionError(
        "PROVIDER_BAD_RESPONSE",
        "Sarvam returned an unreadable transcript file.",
        502,
      );
    }

    const parsed = parseTranscriptPayload(payload);
    if (!parsed) {
      throw new TranscriptionError(
        "PROVIDER_BAD_RESPONSE",
        "Sarvam returned an unexpected transcript format.",
        502,
      );
    }

    transcripts.push(parsed.transcript);
    if (languageCode === null && parsed.languageCode) {
      languageCode = parsed.languageCode;
    }
  }

  return { transcript: transcripts.join("\n\n"), languageCode };
}

async function resultFromStatus(
  client: SarvamAIClient,
  jobId: string,
  status: SarvamAI.JobStatusResponse,
): Promise<ProviderPollResult> {
  switch (status.job_state) {
    case "Accepted":
    case "Pending":
      return { status: "pending", providerJobId: jobId };
    case "Running":
      return { status: "processing", providerJobId: jobId };
    case "Failed":
      return { status: "failed", errorMessage: failureMessage(status) };
    case "Completed": {
      try {
        const transcript = await downloadTranscript(client, jobId, status);
        if (!transcript) {
          return {
            status: "failed",
            errorMessage:
              "Sarvam completed the job without returning a transcript.",
          };
        }
        return {
          status: "completed",
          transcript: transcript.transcript,
          languageCode: transcript.languageCode,
        };
      } catch (error) {
        if (
          error instanceof TranscriptionError &&
          error.code === "PROVIDER_BAD_RESPONSE"
        ) {
          return { status: "failed", errorMessage: error.message };
        }
        throw error;
      }
    }
    default:
      return {
        status: "failed",
        errorMessage: "Sarvam returned an unknown job status.",
      };
  }
}

export class SarvamTranscriptionProvider implements TranscriptionProvider {
  readonly id = "sarvam";
  readonly model: string;
  private readonly config: SarvamConfig;

  constructor() {
    this.config = readConfig();
    this.model = this.config.model;
  }

  async start(input: ProviderAudioInput): Promise<ProviderStartResult> {
    const client = createClient(this.config);

    try {
      const job = await client.speechToTextJob.initialise({
        job_parameters: {
          model: this.config.model as SarvamAI.SpeechToTextBatchModel,
          mode: "transcribe",
          language_code: this.config
            .languageCode as SarvamAI.SpeechToTextLanguage,
        },
      });
      const jobId = job.job_id;
      if (!jobId) {
        throw new TranscriptionError(
          "PROVIDER_BAD_RESPONSE",
          "Sarvam did not return a job ID.",
          502,
        );
      }

      const fileName = uploadFileName(input.fileName);
      const links = await client.speechToTextJob.getUploadLinks({
        job_id: jobId,
        files: [fileName],
      });
      const uploadUrl = signedUrlFor(
        links.upload_urls,
        fileName,
        "Sarvam did not return an upload URL for the recording.",
      );
      await uploadAudio(uploadUrl, input);

      const started = await client.speechToTextJob.start(jobId);
      const result = await resultFromStatus(client, jobId, started);

      if (result.status === "failed") {
        throw new TranscriptionError(
          "PROVIDER_JOB_FAILED",
          result.errorMessage,
          502,
        );
      }

      return result;
    } catch (error) {
      throw mapSarvamError(error, "start transcription");
    }
  }

  async poll(providerJobId: string): Promise<ProviderPollResult> {
    const client = createClient(this.config);

    try {
      const status = await client.speechToTextJob.getStatus(providerJobId);
      return await resultFromStatus(client, providerJobId, status);
    } catch (error) {
      throw mapSarvamError(error, "check transcription status");
    }
  }
}
