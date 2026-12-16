import crypto from 'crypto';
import path from 'path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import env from '../config/env';
import storage_rawat, { ttl } from '../config/storage';
import { app_ka_error } from '../utils/errors';

const build_key = (userId: string, originalName: string): string => {
  const rawExt = path.extname(originalName).toLowerCase();
  const safeExt = rawExt.replace(/[^a-z0-9.]/g, '') || '.bin';
  return `verifications/${userId}/${crypto.randomUUID()}${safeExt}`;
};

const upload_doc = async (
  userId: string,
  file: { buffer: Buffer; mimetype: string; originalname: string }
): Promise<string> => {
  if (!env.s3bucket) {
    throw new app_ka_error('Object storage bucket is not configured', 500);
  }

  const dockey = build_key(userId, file.originalname);

  await storage_rawat.send(
    new PutObjectCommand({
      Bucket: env.s3bucket,
      Key: dockey,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );

  return dockey;
};

const get_achawaladoc = async (dockey: string): Promise<string> => {
  if (!env.s3bucket) {
    throw new app_ka_error('Object storage bucket is not configured', 500);
  }

  const command = new GetObjectCommand({
    Bucket: env.s3bucket,
    Key: dockey,
  });

  return getSignedUrl(storage_rawat, command, { expiresIn: ttl });
};

const deletedoc = async (dockey: string): Promise<void> => {
  if (!env.s3bucket) {
    throw new app_ka_error('Object storage bucket is not configured', 500);
  }

  await storage_rawat.send(
    new DeleteObjectCommand({
      Bucket: env.s3bucket,
      Key: dockey,
    })
  );
};

export { build_key, upload_doc, get_achawaladoc, deletedoc };
