import { S3Client } from "@aws-sdk/client-s3";

const globalForS3 = globalThis as unknown as {
  trustvaultS3?: S3Client;
};

export function getBucketName(): string {
  return process.env.S3_BUCKET || "trustvault-docs";
}

export function getS3Client(): S3Client {
  if (!globalForS3.trustvaultS3) {
    const endpoint =
      process.env.AWS_ENDPOINT_URL_S3 || process.env.S3_ENDPOINT;
    const region =
      process.env.AWS_REGION || process.env.S3_REGION || "ap-southeast-1";
    const accessKeyId =
      process.env.AWS_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID;
    const secretAccessKey =
      process.env.AWS_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY;

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new Error(
        "Object Storage credentials (AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY) are not configured"
      );
    }

    globalForS3.trustvaultS3 = new S3Client({
      region,
      endpoint,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      forcePathStyle: true,
    });
  }

  return globalForS3.trustvaultS3;
}

