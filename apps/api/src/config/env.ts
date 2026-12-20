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
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
  DATABASE_URL: z.string().url(),
  APP_ORIGIN: z.string().url().optional(),
  RENDER_EXTERNAL_URL: z.string().url().optional(),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  SUPABASE_STORAGE_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9._-]*$/).default('campusos-private-documents'),
  DB_POOL_MAX: z.coerce.number().int().positive().max(100).default(10),
  PRIVATE_STORAGE_DIR: z.string().min(1).default('.private-storage'),
}).superRefine((environment, context) => {
  if (environment.NODE_ENV === 'production' && !environment.APP_ORIGIN && !environment.RENDER_EXTERNAL_URL) {
    context.addIssue({
      code: 'custom',
      path: ['APP_ORIGIN'],
      message: 'Set APP_ORIGIN or run behind a platform that provides RENDER_EXTERNAL_URL',
    });
  }
  if (Boolean(environment.SUPABASE_URL) !== Boolean(environment.SUPABASE_SECRET_KEY)) {
    context.addIssue({
      code: 'custom',
      path: ['SUPABASE_SECRET_KEY'],
      message: 'SUPABASE_URL and SUPABASE_SECRET_KEY must be configured together',
    });
  }
  if (environment.NODE_ENV === 'production' && (!environment.SUPABASE_URL || !environment.SUPABASE_SECRET_KEY)) {
    context.addIssue({
      code: 'custom',
      path: ['SUPABASE_URL'],
      message: 'Production requires private Supabase Storage configuration',
    });
  }
  if (
    environment.NODE_ENV === 'production' &&
    environment.SUPABASE_URL &&
    !/^https:\/\//i.test(environment.SUPABASE_URL)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['SUPABASE_URL'],
      message: 'Production Supabase Storage must use HTTPS',
    });
  }
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const issues = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const config = {
  ...result.data,
  APP_ORIGIN: result.data.APP_ORIGIN ?? result.data.RENDER_EXTERNAL_URL,
  API_PORT: result.data.PORT ?? result.data.API_PORT,
};
