// Lambda handler: derive the ITCZ and write itcz.json to S3.
// Triggered on a 6-hour schedule (EventBridge). The static frontend reads the
// object from CloudFront. AWS SDK v3 is preinstalled in the Lambda Node runtime.
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { deriveITCZ } from './derive.mjs';

const BUCKET = process.env.DATA_BUCKET;
const KEY = process.env.DATA_KEY || 'data/itcz.json';
const s3 = new S3Client({});

export async function handler() {
  const data = await deriveITCZ();
  const body = JSON.stringify(data);
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: KEY,
      Body: body,
      ContentType: 'application/json',
      CacheControl: 'public, max-age=1800',
    })
  );
  return { statusCode: 200, latest_day: data.latest_day, bytes: body.length };
}
