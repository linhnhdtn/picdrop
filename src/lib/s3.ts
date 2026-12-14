import { Readable } from "node:stream";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

// MinIO when S3_ENDPOINT is set, AWS S3 when it is empty: only env changes.
const endpoint = process.env.S3_ENDPOINT || undefined;

export const bucket = process.env.S3_BUCKET ?? "picdrop";

export const s3 = new S3Client({
  region: process.env.S3_REGION || "us-east-1",
  endpoint,
  forcePathStyle: Boolean(endpoint), // MinIO needs path-style URLs
  credentials:
    process.env.S3_ACCESS_KEY && process.env.S3_SECRET_KEY
      ? {
          accessKeyId: process.env.S3_ACCESS_KEY,
          secretAccessKey: process.env.S3_SECRET_KEY,
        }
      : undefined, // fall back to the AWS default chain (IAM role etc.)
});

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

/** Streams an object as a web ReadableStream, ready for `new Response(...)`. */
export async function getObjectStream(key: string) {
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!res.Body) throw new Error(`Empty body for ${key}`);
  return {
    stream: Readable.toWeb(res.Body as Readable) as ReadableStream<Uint8Array>,
    contentType: res.ContentType,
    contentLength: res.ContentLength,
  };
}

/** Node stream variant, for piping into archiver (zip). */
export async function getObjectNodeStream(key: string): Promise<Readable> {
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!res.Body) throw new Error(`Empty body for ${key}`);
  return res.Body as Readable;
}

export async function deleteObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await s3.send(
    new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
    }),
  );
}

export async function pingBucket(): Promise<void> {
  await s3.send(new HeadBucketCommand({ Bucket: bucket }));
}
