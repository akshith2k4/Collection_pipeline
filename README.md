# Call Archive

A private Next.js dashboard for call recordings stored in an Amazon S3 bucket. It decodes call-recorder filenames into contacts, formatted phone numbers, and call times, then supports searching and sorting by those details, secure in-browser playback, original-file downloads, and on-demand speech-to-text transcription. Non-audio objects in the bucket are ignored.

S3 remains the source of truth for recordings and file metadata; the app never copies audio into Postgres. Only transcription records (keyed by S3 object key) are stored in Neon Postgres, and audio bytes are passed to the configured speech-to-text provider only when a user starts a transcription. S3, database, and provider credentials are read only in server-side code. The browser receives metadata and short-lived presigned URLs, never the bucket keys.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your environment file from the template:

   ```bash
   cp .env.example .env.local
   ```

   You can also use `.env`; both are loaded by Next.js and ignored by git.

3. Fill in the values:

   ```dotenv
   S3_BUCKET=your-bucket-name
   S3_REGION=ap-south-1
   S3_ACCESS_KEY_ID=your-access-key-id
   S3_SECRET_ACCESS_KEY=your-secret-access-key

   S3_PREFIX=
   S3_ENDPOINT=
   S3_FORCE_PATH_STYLE=false
   S3_SESSION_TOKEN=

   DATABASE_URL=postgresql://user:password@host-pooler/database?sslmode=require
   DATABASE_URL_UNPOOLED=postgresql://user:password@host/database?sslmode=require

   STT_PROVIDER=sarvam
   SARVAM_API_KEY=your-sarvam-api-key
   SARVAM_STT_MODEL=saaras:v4
   SARVAM_STT_LANGUAGE_CODE=unknown
   ```

   Do not prefix any of these with `NEXT_PUBLIC_`.

4. Apply the database migration:

   ```bash
   npm run db:migrate
   ```

   This uses `DATABASE_URL_UNPOOLED` when present and creates the transcription table.

5. Start the dashboard:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `S3_BUCKET` | Yes | Bucket that receives the phone uploads. |
| `S3_REGION` | Yes | Bucket region, for example `ap-south-1` or `us-east-1`. |
| `S3_ACCESS_KEY_ID` | Yes | IAM access key ID, read on the server only. |
| `S3_SECRET_ACCESS_KEY` | Yes | IAM secret access key, read on the server only. |
| `S3_PREFIX` | No | Restrict the library to one folder, for example `recordings/`. |
| `S3_ENDPOINT` | No | Custom endpoint for S3-compatible storage such as MinIO, R2, or Wasabi. |
| `S3_FORCE_PATH_STYLE` | No | Set `true` if your S3-compatible provider requires path-style URLs. |
| `S3_SESSION_TOKEN` | No | Session token when using temporary STS credentials. |
| `DATABASE_URL` | Yes for transcription | Pooled Neon Postgres connection URL used by the app. |
| `DATABASE_URL_UNPOOLED` | No | Direct connection URL used by `npm run db:migrate`; falls back to `DATABASE_URL`. |
| `STT_PROVIDER` | No | Transcription provider ID; defaults to `sarvam`. |
| `SARVAM_API_KEY` | Yes for Sarvam | Server-side Sarvam API subscription key. |
| `SARVAM_STT_MODEL` | No | Sarvam batch model; defaults to `saaras:v4`. |
| `SARVAM_STT_LANGUAGE_CODE` | No | BCP-47 language code or `unknown` for auto-detection. |

## Transcription

Select a recording, open its details, and click **Transcribe**. The server downloads the audio from S3, submits it to the Sarvam Batch speech-to-text API, and stores the job status and transcript in Neon. While a job is active, the details panel polls the server for updates. Failed jobs can be retried, and completed recordings can be transcribed again.

Sarvam Batch is used for every recording so calls up to two hours long are supported. Starting a transcription sends the recording to Sarvam; only the resulting transcription metadata and text are stored in Neon. Deleting rows from `transcriptions` has no effect on the audio objects in S3.

## IAM permissions

The dashboard only needs to list the bucket and read objects:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::your-bucket-name"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::your-bucket-name/*"
    }
  ]
}
```

If the bucket uses SSE-KMS, also allow `kms:Decrypt` for the relevant key. No write or delete permissions are needed.

## Recording names

Files named like `Contact(00918341582042)_20261226095132.mp3` display as the contact name, the phone number formatted with its country code, and the call date and time on the interface. Samsung call recordings such as `Call recording Sai Fabric Care Laundry_261228_155700.m4a` and `Rahul Kumar-2612281521.awb` are also decoded into contact, number, and call time. When recordings are uploaded under a per-collector S3 folder (for example `Ravi/recording.mp3`), the folder name is shown as the collector/User. Unnamed callers display their formatted number instead. Unrecognized filenames fall back to the filename without its extension. The original filename stays visible in recording details and is kept for downloads.

## Supported audio formats

MP3, WAV, M4A, AAC, OGG, Opus, FLAC, WebM, AMR, AWB, 3GA, 3GP, CAF, and WMA. All listed recordings can be downloaded; in-browser playback depends on the audio codec your browser supports. Preview links are generated per request and expire after 15 minutes.

## Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm run start      # production server
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm run db:migrate # apply Neon migrations
```

## Deploying safely

This dashboard does not include a login screen. Anyone who can reach the deployed URL can see the bucket's recording file names and request playback/download links. Before exposing it outside a trusted network, place it behind SSO, a VPN, Vercel Deployment Protection, or an authenticated reverse proxy.
