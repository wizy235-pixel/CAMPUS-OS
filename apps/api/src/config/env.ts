import { config as loadDotEnv } from 'dotenv';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

loadDotEnv({
  path: resolve(fileURLToPath(new URL('../../../..', import.meta.url)), '.env'),
});

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().url(),
  APP_ORIGIN: z.string().url().optional(),
  DB_POOL_MAX: z.coerce.number().int().positive().max(100).default(10),
  PRIVATE_STORAGE_DIR: z.string().min(1).default('.private-storage'),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const issues = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const config = result.data;
