const RECORDING_PATTERN = /^(.*?)\s*\(([^()]+)\)\s*_(\d{14})$/;
const TIMESTAMP_PATTERN = /^(.*?)[_\s-](\d{14})$/;
const PHONE_CHARACTERS = /^\+?[\d\s().-]+$/;

const RECORDING_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

export interface RecordingMetadata {
  title: string;
  contactName: string | null;
  phoneNumber: string | null;
  phoneDigits: string | null;
  recordedAt: Date | null;
}

function stripExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

function parseTimestamp(value: string): Date | null {
  if (!/^\d{14}$/.test(value)) return null;

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(4, 6));
  const day = Number(value.slice(6, 8));
  const hour = Number(value.slice(8, 10));
  const minute = Number(value.slice(10, 12));
  const second = Number(value.slice(12, 14));

  if (
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const date = new Date(
    Date.UTC(year, month - 1, day, hour, minute, second),
  );

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second
  ) {
    return null;
  }

  return date;
}

function formatInternationalPhone(digits: string): string {
  if (digits.startsWith("1") && digits.length === 11) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }

  if (digits.startsWith("91") && digits.length === 12) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }

  return `+${digits}`;
}

function formatLocalPhone(digits: string): string {
  const local =
    digits.startsWith("0") && digits.length === 11 ? digits.slice(1) : digits;

  return local.length === 10
    ? `${local.slice(0, 5)} ${local.slice(5)}`
    : local;
}

function parsePhone(raw: string): { display: string; digits: string } | null {
  const value = raw.trim();
  if (!value || !PHONE_CHARACTERS.test(value)) return null;

  let digits = value.replace(/\D/g, "");
  let international = value.startsWith("+");

  if (!international && digits.startsWith("00")) {
    digits = digits.slice(2);
    international = true;
  }

  if (digits.length < 7 || digits.length > 15) return null;

  if (international) {
    return { display: formatInternationalPhone(digits), digits };
  }

  const local =
    digits.startsWith("0") && digits.length === 11 ? digits.slice(1) : digits;

  return { display: formatLocalPhone(local), digits: local };
}

function isPhoneLike(label: string): boolean {
  return /^[\d\s().+-]+$/.test(label) && label.replace(/\D/g, "").length >= 5;
}

export function parseRecording(name: string): RecordingMetadata {
  const base = stripExtension(name);
  const matched = base.match(RECORDING_PATTERN);

  if (matched) {
    const rawContact = matched[1].trim();
    const rawPhone = matched[2].trim();
    const phone = parsePhone(rawPhone);
    const recordedAt = parseTimestamp(matched[3]);
    const contactName =
      rawContact && !isPhoneLike(rawContact) ? rawContact : null;
    const phoneNumber = phone?.display ?? (rawPhone || null);
    const title = contactName ?? phoneNumber ?? (rawContact || base);

    return {
      title,
      contactName,
      phoneNumber,
      phoneDigits: phone?.digits ?? (rawPhone.replace(/\D/g, "") || null),
      recordedAt,
    };
  }

  const stamped = base.match(TIMESTAMP_PATTERN);
  const recordedAt = stamped ? parseTimestamp(stamped[2]) : null;

  if (stamped && recordedAt) {
    return {
      title: stamped[1].trim() || base,
      contactName: null,
      phoneNumber: null,
      phoneDigits: null,
      recordedAt,
    };
  }

  return {
    title: base,
    contactName: null,
    phoneNumber: null,
    phoneDigits: null,
    recordedAt: null,
  };
}

export function formatRecordingDateTime(date: Date): string {
  return RECORDING_DATE_FORMATTER.format(date);
}
