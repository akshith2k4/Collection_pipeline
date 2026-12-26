import "server-only";

import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import type {
  FilesResponse,
  StorageInfo,
  StoredFile,
} from "@/lib/types";

const SIGNED_URL_TTL_SECONDS = 15 * 60;

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "wave",
  "m4a",
  "aac",
  "ogg",
  "oga",
  "opus",
  "flac",
  "webm",
  "amr",
  "awb",
  "3ga",
  "3gp",
  "caf",
  "wma",
]);

const CONTENT_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  wave: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  flac: "audio/flac",
  webm: "audio/webm",
  amr: "audio/amr",
  awb: "audio/amr-wb",
  "3ga": "audio/3gpp",
  "3gp": "audio/3gpp",
  caf: "audio/x-caf",
  wma: "audio/x-ms-wma",
};

interface StorageConfig {
  bucket: string;
  region: string;
  prefix: string;
  endpoint?: string;
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
}

export class StorageError extends Error {
  readonly code: string;
  readonly status: number;
  readonly missing?: string[];

  constructor(code: string, message: string, status: number, missing?: string[]) {
    super(message);
    this.name = "StorageError";
    this.code = code;
    this.status = status;
    this.missing = missing;
  }
}

function readConfig(): StorageConfig {
  const missing: string[] = [];

  const bucket = process.env.S3_BUCKET?.trim() ?? "";
  const region = process.env.S3_REGION?.trim() ?? "";
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim() ?? "";

  if (!bucket) missing.push("S3_BUCKET");
  if (!region) missing.push("S3_REGION");
  if (!accessKeyId) missing.push("S3_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("S3_SECRET_ACCESS_KEY");

  if (missing.length > 0) {
    throw new StorageError(
      "CONFIG_MISSING",
      "Some required S3 settings are missing from the server environment.",
      503,
      missing,
    );
  }

  const rawPrefix = (process.env.S3_PREFIX ?? "").trim().replace(/^\/+/, "");
  const prefix =
    rawPrefix && !rawPrefix.endsWith("/") ? `${rawPrefix}/` : rawPrefix;

  const rawEndpoint = process.env.S3_ENDPOINT?.trim() || undefined;
  let endpoint: string | undefined;

  if (rawEndpoint) {
    try {
      const parsed = new URL(rawEndpoint);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Unsupported protocol");
      }
      endpoint = rawEndpoint.replace(/\/+$/, "");
    } catch {
      throw new StorageError(
        "CONFIG_INVALID",
        "S3_ENDPOINT must be a valid http or https URL.",
        503,
      );
    }
  }

  return {
    bucket,
    region,
    prefix,
    endpoint,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    accessKeyId,
    secretAccessKey,
    sessionToken: process.env.S3_SESSION_TOKEN?.trim() || undefined,
  };
}

function createClient(config: StorageConfig): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      sessionToken: config.sessionToken,
    },
  });
}

function publicStorage(config: StorageConfig): StorageInfo {
  return {
    bucket: config.bucket,
    region: config.region,
    prefix: config.prefix,
  };
}

function extensionFor(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  const extension = name.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,10}$/.test(extension) ? extension : "";
}

function toStoredFile(
  item: {
    Key?: string;
    Size?: number;
    LastModified?: Date;
    ETag?: string;
    StorageClass?: string;
  },
  prefix: string,
): StoredFile | null {
  const key = item.Key;
  if (!key || key.endsWith("/")) return null;

  const relative =
    prefix && key.startsWith(prefix) ? key.slice(prefix.length) : key;
  const segments = relative.split("/");
  const name = segments.pop() || key;
  const extension = extensionFor(name);
  if (!AUDIO_EXTENSIONS.has(extension)) return null;

  const modified =
    item.LastModified instanceof Date &&
    !Number.isNaN(item.LastModified.getTime())
      ? item.LastModified.toISOString()
      : new Date(0).toISOString();

  return {
    key,
    name,
    folder: segments.join("/"),
    extension: extension.toUpperCase(),
    size: typeof item.Size === "number" ? item.Size : 0,
    lastModified: modified,
    etag: item.ETag ? item.ETag.replace(/^"|"$/g, "") : null,
    storageClass: item.StorageClass ?? "STANDARD",
  };
}

export async function listStoredFiles(): Promise<
  Omit<FilesResponse, "transcriptions">
> {
  const config = readConfig();

  try {
    const client = createClient(config);
    const files: StoredFile[] = [];
    let continuationToken: string | undefined;

    do {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: config.bucket,
          Prefix: config.prefix || undefined,
          ContinuationToken: continuationToken,
          MaxKeys: 1000,
        }),
      );

      for (const item of page.Contents ?? []) {
        const file = toStoredFile(
          {
            Key: item.Key,
            Size: item.Size,
            LastModified: item.LastModified,
            ETag: item.ETag,
            StorageClass: item.StorageClass,
          },
          config.prefix,
        );
        if (file) files.push(file);
      }

      continuationToken = page.IsTruncated
        ? page.NextContinuationToken
        : undefined;

      if (page.IsTruncated && !continuationToken) {
        throw new StorageError(
          "S3_ERROR",
          "S3 returned an incomplete file listing. Try refreshing.",
          502,
        );
      }
    } while (continuationToken);

    return {
      files,
      storage: publicStorage(config),
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    throw toStorageError(error);
  }
}

function contentDisposition(
  disposition: "inline" | "attachment",
  filename: string,
): string {
  const ascii =
    filename
      .normalize("NFKD")
      .replace(/[^\x20-\x7e]/g, "_")
      .replace(/["\\]/g, "_")
      .trim() || "recording";

  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function inspectRecordingKey(
  config: StorageConfig,
  key: string,
): { name: string; contentType: string | undefined } {
  if (!key || key.length > 1024 || key.includes("\0")) {
    throw new StorageError(
      "INVALID_KEY",
      "A valid recording key is required.",
      400,
    );
  }

  if (config.prefix && !key.startsWith(config.prefix)) {
    throw new StorageError(
      "INVALID_KEY",
      "That recording is outside the configured S3 prefix.",
      400,
    );
  }

  const name = key.split("/").pop() || "recording";
  const extension = extensionFor(name);
  if (!AUDIO_EXTENSIONS.has(extension)) {
    throw new StorageError(
      "INVALID_KEY",
      "Only audio recordings can be opened.",
      400,
    );
  }

  return { name, contentType: CONTENT_TYPES[extension] };
}

export interface StoredRecordingObject {
  file: StoredFile;
  contentType: string;
  audio: Uint8Array;
}

export async function getStoredRecording(
  key: string,
): Promise<StoredRecordingObject> {
  const config = readConfig();
  const { contentType } = inspectRecordingKey(config, key);

  try {
    const client = createClient(config);
    const response = await client.send(
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: key,
      }),
    );

    if (!response.Body) {
      throw new StorageError(
        "S3_ERROR",
        "S3 returned an empty recording.",
        502,
      );
    }

    const audio = await response.Body.transformToByteArray();
    const file = toStoredFile(
      {
        Key: key,
        Size: response.ContentLength ?? audio.byteLength,
        LastModified: response.LastModified,
        ETag: response.ETag,
        StorageClass: response.StorageClass,
      },
      config.prefix,
    );

    if (!file) {
      throw new StorageError(
        "INVALID_KEY",
        "Only audio recordings can be transcribed.",
        400,
      );
    }

    return {
      file,
      contentType:
        contentType ?? response.ContentType ?? "application/octet-stream",
      audio,
    };
  } catch (error) {
    throw toStorageError(error);
  }
}

export async function createSignedFileUrl(
  key: string,
  disposition: "inline" | "attachment",
): Promise<{ url: string; expiresIn: number }> {
  const config = readConfig();
  const { name, contentType } = inspectRecordingKey(config, key);

  try {
    const client = createClient(config);

    const command = new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
      ResponseContentDisposition: contentDisposition(disposition, name),
      ...(contentType ? { ResponseContentType: contentType } : {}),
    });

    const url = await getSignedUrl(client, command, {
      expiresIn: SIGNED_URL_TTL_SECONDS,
    });

    return { url, expiresIn: SIGNED_URL_TTL_SECONDS };
  } catch (error) {
    throw toStorageError(error);
  }
}

export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;

  const candidate = error as {
    name?: string;
    Code?: string;
    code?: string;
    $metadata?: { httpStatusCode?: number };
  };

  const code = candidate?.name ?? candidate?.Code ?? candidate?.code ?? "";
  const httpStatus = candidate?.$metadata?.httpStatusCode;

  if (code === "NoSuchKey") {
    return new StorageError(
      "FILE_NOT_FOUND",
      "The recording was not found in the bucket. Refresh the library and try again.",
      404,
    );
  }

  if (
    code === "NoSuchBucket" ||
    code === "NotFound" ||
    httpStatus === 404
  ) {
    return new StorageError(
      "BUCKET_NOT_FOUND",
      "The configured bucket was not found. Check S3_BUCKET and S3_REGION.",
      404,
    );
  }

  if (
    [
      "InvalidAccessKeyId",
      "SignatureDoesNotMatch",
      "InvalidToken",
      "ExpiredToken",
      "CredentialsProviderError",
    ].includes(code)
  ) {
    return new StorageError(
      "AUTH_FAILED",
      "S3 rejected the server credentials. Check the access key, secret, and session token.",
      502,
    );
  }

  if (code === "AccessDenied" || code === "AllAccessDisabled") {
    return new StorageError(
      "ACCESS_DENIED",
      "These credentials cannot read the bucket. Allow s3:ListBucket and s3:GetObject.",
      403,
    );
  }

  if (
    [
      "PermanentRedirect",
      "AuthorizationHeaderMalformed",
      "IllegalLocationConstraintException",
    ].includes(code) ||
    httpStatus === 301
  ) {
    return new StorageError(
      "REGION_MISMATCH",
      "The bucket is in a different region. Check S3_REGION.",
      502,
    );
  }

  if (
    [
      "NetworkingError",
      "TimeoutError",
      "ECONNREFUSED",
      "ENOTFOUND",
      "ETIMEDOUT",
      "EAI_AGAIN",
    ].includes(code)
  ) {
    return new StorageError(
      "UNREACHABLE",
      "Could not reach S3. Check S3_ENDPOINT, network access, and the bucket region.",
      502,
    );
  }

  if (
    code === "SlowDown" ||
    code === "Throttling" ||
    code === "ThrottlingException" ||
    httpStatus === 429
  ) {
    return new StorageError(
      "THROTTLED",
      "S3 is throttling requests. Wait a moment and try again.",
      503,
    );
  }

  if (code === "RequestTimeTooSkewed") {
    return new StorageError(
      "CLOCK_SKEW",
      "The server clock is out of sync with S3. Correct the system time and try again.",
      502,
    );
  }

  return new StorageError(
    "S3_ERROR",
    "S3 could not complete the request. Check the server logs and bucket configuration.",
    502,
  );
}
