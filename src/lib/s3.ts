import "server-only";

import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import type {
  FileCategory,
  FilesResponse,
  PreviewKind,
  StorageInfo,
  StoredFile,
} from "@/lib/types";

const REQUIRED_ENV = [
  "S3_BUCKET",
  "S3_REGION",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
] as const;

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
  "3ga",
  "3gp",
  "caf",
  "wma",
]);

const AUDIO_PREVIEW_EXTENSIONS = new Set([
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
  "3ga",
  "3gp",
  "caf",
]);

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "bmp",
  "svg",
  "heic",
  "heif",
  "tif",
  "tiff",
]);

const IMAGE_PREVIEW_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "bmp",
]);

const DOCUMENT_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "txt",
  "rtf",
  "csv",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "md",
  "json",
  "xml",
  "log",
  "odt",
  "ods",
]);

const VIDEO_EXTENSIONS = new Set([
  "mp4",
  "mov",
  "m4v",
  "mkv",
  "avi",
  "wmv",
  "flv",
  "mpeg",
  "mpg",
]);

const VIDEO_PREVIEW_EXTENSIONS = new Set(["mp4", "mov", "m4v"]);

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
  "3ga": "audio/3gpp",
  "3gp": "audio/3gpp",
  caf: "audio/x-caf",
  wma: "audio/x-ms-wma",
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/mp4",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  wmv: "video/x-ms-wmv",
  mpeg: "video/mpeg",
  mpg: "video/mpeg",
  flv: "video/x-flv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  json: "application/json",
  xml: "application/xml",
  rtf: "application/rtf",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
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

function categoryFor(extension: string): FileCategory {
  if (AUDIO_EXTENSIONS.has(extension)) return "audio";
  if (IMAGE_EXTENSIONS.has(extension)) return "image";
  if (DOCUMENT_EXTENSIONS.has(extension)) return "document";
  if (VIDEO_EXTENSIONS.has(extension)) return "video";
  return "other";
}

function previewKindFor(
  extension: string,
  category: FileCategory,
): PreviewKind | null {
  if (AUDIO_PREVIEW_EXTENSIONS.has(extension)) return "audio";
  if (category === "image" && IMAGE_PREVIEW_EXTENSIONS.has(extension)) {
    return "image";
  }
  if (extension === "pdf") return "pdf";
  if (VIDEO_PREVIEW_EXTENSIONS.has(extension)) return "video";
  return null;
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
  const category = categoryFor(extension);
  const modified =
    item.LastModified instanceof Date &&
    !Number.isNaN(item.LastModified.getTime())
      ? item.LastModified.toISOString()
      : new Date(0).toISOString();

  return {
    key,
    name,
    folder: segments.join("/"),
    extension: extension ? extension.toUpperCase() : "FILE",
    category,
    previewKind: previewKindFor(extension, category),
    size: typeof item.Size === "number" ? item.Size : 0,
    lastModified: modified,
    etag: item.ETag ? item.ETag.replace(/^"|"$/g, "") : null,
    storageClass: item.StorageClass ?? "STANDARD",
  };
}

export async function listStoredFiles(): Promise<FilesResponse> {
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
      .trim() || "file";

  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export async function createSignedFileUrl(
  key: string,
  disposition: "inline" | "attachment",
): Promise<{ url: string; expiresIn: number }> {
  const config = readConfig();

  if (!key || key.length > 1024 || key.includes("\0")) {
    throw new StorageError("INVALID_KEY", "A valid file key is required.", 400);
  }

  if (config.prefix && !key.startsWith(config.prefix)) {
    throw new StorageError(
      "INVALID_KEY",
      "That file is outside the configured S3 prefix.",
      400,
    );
  }

  try {
    const client = createClient(config);
    const name = key.split("/").pop() || "file";
    const extension = extensionFor(name);
    const contentType = CONTENT_TYPES[extension];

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
    ].includes(code) ||
    ([...["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "EAI_AGAIN"]].includes(
      candidate?.code ?? "",
    ) &&
      !candidate?.Code)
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
