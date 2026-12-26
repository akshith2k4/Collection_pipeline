# Call Archive

A private Next.js dashboard for call recordings stored in an Amazon S3 bucket. It decodes call-recorder filenames into contacts, formatted phone numbers, and call times, then supports searching and sorting by those details, secure in-browser playback, and original-file downloads. Non-audio objects in the bucket are ignored.

S3 credentials are read only in server-side code. The browser receives metadata and short-lived presigned URLs, never the bucket keys.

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
   ```

   Do not prefix any of these with `NEXT_PUBLIC_`.

4. Start the dashboard:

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

Files named like `Contact(00918341582042)_20261226095132.mp3` display as the contact name, the phone number formatted with its country code, and the call date and time on the interface. Unnamed callers display their formatted number instead. Unrecognized filenames fall back to the filename without its extension. The original filename stays visible in recording details and is kept for downloads.

## Supported audio formats

MP3, WAV, M4A, AAC, OGG, Opus, FLAC, WebM, AMR, 3GA, 3GP, CAF, and WMA. All listed recordings can be downloaded; in-browser playback depends on the audio codec your browser supports. Preview links are generated per request and expire after 15 minutes.

## Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm run start      # production server
npm run lint       # ESLint
npm run typecheck  # TypeScript
```

## Deploying safely

This dashboard does not include a login screen. Anyone who can reach the deployed URL can see the bucket's recording file names and request playback/download links. Before exposing it outside a trusted network, place it behind SSO, a VPN, Vercel Deployment Protection, or an authenticated reverse proxy.
