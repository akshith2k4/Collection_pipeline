export interface ProviderAudioInput {
  fileName: string;
  contentType: string;
  audio: Uint8Array;
}

export interface ProviderCompleted {
  status: "completed";
  transcript: string;
  languageCode: string | null;
}

export interface ProviderActive {
  status: "pending" | "processing";
  providerJobId: string;
}

export interface ProviderFailed {
  status: "failed";
  errorMessage: string;
}

export type ProviderStartResult = ProviderCompleted | ProviderActive;
export type ProviderPollResult =
  | ProviderCompleted
  | ProviderActive
  | ProviderFailed;

export interface TranscriptionProvider {
  readonly id: string;
  readonly model: string;
  start(input: ProviderAudioInput): Promise<ProviderStartResult>;
  poll(providerJobId: string): Promise<ProviderPollResult>;
}
