import "server-only";

import {
  getTranscription,
  toPublicTranscription,
  updateTranscriptionResult,
  upsertTranscriptionStart,
} from "@/lib/db";
import { getStoredRecording } from "@/lib/s3";
import { TranscriptionError } from "@/lib/transcription/errors";
import {
  getProviderById,
  getTranscriptionProvider,
} from "@/lib/transcription/providers";
import type { TranscriptionRecord } from "@/lib/types";

export async function startRecordingTranscription(
  key: string,
  options: { force?: boolean } = {},
): Promise<TranscriptionRecord> {
  const existing = await getTranscription(key);

  if (existing?.status === "pending" || existing?.status === "processing") {
    return toPublicTranscription(existing);
  }

  if (existing?.status === "completed" && !options.force) {
    return toPublicTranscription(existing);
  }

  const recording = await getStoredRecording(key);
  const provider = getTranscriptionProvider();
  const result = await provider.start({
    fileName: recording.file.name,
    contentType: recording.contentType,
    audio: recording.audio,
  });
  const saved = await upsertTranscriptionStart({
    key,
    provider: provider.id,
    model: provider.model,
    result,
  });

  return toPublicTranscription(saved);
}

export async function refreshRecordingTranscription(
  key: string,
): Promise<TranscriptionRecord | null> {
  const existing = await getTranscription(key);
  if (!existing) return null;

  if (existing.status !== "pending" && existing.status !== "processing") {
    return toPublicTranscription(existing);
  }

  if (!existing.providerJobId) {
    return toPublicTranscription(existing);
  }

  const provider = getProviderById(existing.provider);
  const result = await provider.poll(existing.providerJobId);

  if (
    (result.status === "pending" || result.status === "processing") &&
    result.status === existing.status
  ) {
    return toPublicTranscription(existing);
  }

  const updated = await updateTranscriptionResult(key, result);
  if (updated) return toPublicTranscription(updated);

  const current = await getTranscription(key);
  if (!current) {
    throw new TranscriptionError(
      "TRANSCRIPTION_NOT_FOUND",
      "The transcription record no longer exists.",
      404,
    );
  }
  return toPublicTranscription(current);
}
