import { S3Client, S3ClientConfig } from '@aws-sdk/client-s3';
import env from './env';

const credential_rawat: S3ClientConfig = {
  region: env.s3region,
  ...(env.s3endpoint
    ? { endpoint: env.s3endpoint, forcePathStyle: true }
    : {}),
  ...(env.s3accesskeyid && env.s3secretaccesskey
    ? {
        credentials: {
          accessKeyId: env.s3accesskeyid,
          secretAccessKey: env.s3secretaccesskey,
        },
      }
    : {}),
};

const storage_rawat = new S3Client(credential_rawat);

const ttl = 300;

export { ttl };
export default storage_rawat;
