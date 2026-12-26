import "server-only";

import { TranscriptionError } from "@/lib/transcription/errors";
import { SarvamTranscriptionProvider } from "@/lib/transcription/sarvam";
import type { TranscriptionProvider } from "@/lib/transcription/types";

function providerIdFromEnv(): string {
  return (process.env.STT_PROVIDER?.trim() || "sarvam").toLowerCase();
}

function instantiateProvider(id: string): TranscriptionProvider | null {
  if (id === "sarvam") {
    return new SarvamTranscriptionProvider();
  }
  return null;
}

export function getTranscriptionProvider(): TranscriptionProvider {
  const id = providerIdFromEnv();
  const provider = instantiateProvider(id);
  if (provider) return provider;

  throw new TranscriptionError(
    "PROVIDER_NOT_CONFIGURED",
    `STT_PROVIDER "${id}" is not supported. Available providers: sarvam.`,
    503,
  );
}

export function getProviderById(id: string): TranscriptionProvider {
  const provider = instantiateProvider(id.toLowerCase());
  if (provider) return provider;

  throw new TranscriptionError(
    "PROVIDER_NOT_SUPPORTED",
    "This transcription uses a provider that is not configured on this server.",
    503,
  );
}
