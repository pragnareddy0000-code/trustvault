import crypto from "node:crypto";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListBucketsCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { NotFoundError } from "@/lib/authz/errors";
import { getBucketName, getS3Client } from "./s3";

export function generateObjectKey(): string {
  return `docs/${crypto.randomUUID()}`;
}

function isNoSuchBucket(err: unknown): boolean {
  const s3Err = err as { name?: string; Code?: string };
  return s3Err?.name === "NoSuchBucket" || s3Err?.Code === "NoSuchBucket";
}

function isNoSuchKey(err: unknown): boolean {
  const s3Err = err as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    s3Err?.name === "NoSuchKey" ||
    s3Err?.Code === "NoSuchKey" ||
    (!isNoSuchBucket(err) && s3Err?.$metadata?.httpStatusCode === 404)
  );
}

export async function ensureBucketExists(): Promise<void> {
  const s3 = getS3Client();
  const bucket = getBucketName();
  try {
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    console.log(`[TrustVault] Created private S3 bucket '${bucket}'`);
  } catch (err) {
    const s3Err = err as {
      name?: string;
      Code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    if (
      s3Err?.name === "BucketAlreadyOwnedByYou" ||
      s3Err?.name === "BucketAlreadyExists" ||
      s3Err?.Code === "BucketAlreadyOwnedByYou" ||
      s3Err?.Code === "BucketAlreadyExists" ||
      s3Err?.$metadata?.httpStatusCode === 409
    ) {
      return;
    }
    throw err;
  }
}

export async function putDocumentObject(params: {
  objectKey: string;
  body: Buffer;
  contentType: string;
}): Promise<void> {
  const s3 = getS3Client();
  const command = new PutObjectCommand({
    Bucket: getBucketName(),
    Key: params.objectKey,
    Body: params.body,
    ContentType: params.contentType,
  });

  try {
    await s3.send(command);
  } catch (err) {
    if (isNoSuchBucket(err)) {
      await ensureBucketExists();
      await s3.send(command);
      return;
    }
    throw err;
  }
}

export async function getDocumentObjectStream(objectKey: string): Promise<{
  stream: ReadableStream<Uint8Array>;
  contentLength?: number;
}> {
  const s3 = getS3Client();
  const bucket = getBucketName();
  let response;

  try {
    response = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: objectKey,
      })
    );
  } catch (err) {
    const s3Err = err as {
      name?: string;
      Code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    console.error("[TrustVault] S3 GetObject failed:", {
      name: s3Err?.name,
      code: s3Err?.Code,
      status: s3Err?.$metadata?.httpStatusCode,
      bucket,
      objectKey,
    });

    if (isNoSuchBucket(err)) {
      try {
        const listed = await s3.send(new ListBucketsCommand({}));
        console.error(
          "[TrustVault] Existing S3 buckets on branch:",
          listed.Buckets?.map((b) => b.Name) ?? []
        );
      } catch {
        // Ignore ListBuckets failures if scope lacks list permission
      }
      await ensureBucketExists().catch(() => {});
      throw new NotFoundError(
        `Storage bucket '${bucket}' was initialized now. Please re-upload this document.`
      );
    }

    if (isNoSuchKey(err)) {
      throw new NotFoundError(
        objectKey.startsWith("legacy/")
          ? "This legacy database record has no stored file in Object Storage. Re-upload the file to view or download it."
          : "Document object not found in Object Storage"
      );
    }

    throw err;
  }

  if (!response.Body) {
    throw new Error("Object storage returned an empty body");
  }

  const webStream = response.Body.transformToWebStream();
  return {
    stream: webStream,
    contentLength: response.ContentLength,
  };
}

export async function deleteDocumentObject(objectKey: string): Promise<void> {
  const s3 = getS3Client();
  await s3.send(
    new DeleteObjectCommand({
      Bucket: getBucketName(),
      Key: objectKey,
    })
  );
}
