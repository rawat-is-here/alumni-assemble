import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const env_scheme = z.object({
  nodeenv: z.enum(['development', 'production', 'test']).default('development'),
  port: z.coerce.number().int().positive().default(5000),
  databaseurl: z.string().min(1),
  redisurl: z.string().min(1),
  jwtaccesssecret: z.string().min(1),
  jwtrefreshsecret: z.string().min(1),
  jwtaccessexpiresin: z.string().default('15m'),
  jwtrefreshexpiresin: z.string().default('7d'),
  corsorigin: z.string().default('http://localhost:8081'),
  collegeemaildomain: z.string().default('iiitn.ac.in'),
  ADMIN_EMAIL: z.string().trim().email().or(z.literal('')).default(''),
  emailapikey: z.string().default(''),
  emailfrom: z.string().default('noreply@iiitn.ac.in'),
  s3endpoint: z.string().default(''),
  s3region: z.string().default('auto'),
  s3bucket: z.string().default(''),
  s3accesskeyid: z.string().default(''),
  s3secretaccesskey: z.string().default(''),
  linkedinclientid: z.string().default(''),
  linkedinclientsecret: z.string().default(''),
  linkedincallbackurl: z
    .string()
    .default('http://localhost:5000/api/auth/linkedin/callback'),
  aiapikey: z.string().default(''),
  aimodel: z.string().default(''),
});

const parsed_env = env_scheme.safeParse(process.env);

if (!parsed_env.success) {
  console.error(
    'Invalid environment variables:',
    parsed_env.error.flatten().fieldErrors
  );
  process.exit(1);
}

const env = parsed_env.data;

const parseCorsOrigins = (raw: string): true | string[] => {
  if (raw.trim() === '*') {
    return true;
  }
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
};

export { parseCorsOrigins };
export default env;
