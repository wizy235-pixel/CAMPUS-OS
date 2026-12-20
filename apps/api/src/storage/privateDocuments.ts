import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/env.js';

const storageDirectory = resolve(
  fileURLToPath(new URL('../../../..', import.meta.url)),
  config.PRIVATE_STORAGE_DIR,
);

export async function storePrivateDocument(storageKey: string, body: Buffer, mediaType: string) {
  if (config.SUPABASE_URL && config.SUPABASE_SECRET_KEY) {
    const uploadBody = new ArrayBuffer(body.byteLength);
    new Uint8Array(uploadBody).set(body);
    const response = await fetch(storageObjectUrl(storageKey), {
      method: 'POST',
      headers: storageHeaders({
        'Content-Type': mediaType,
        'x-upsert': 'true',
      }),
      body: uploadBody,
      signal: AbortSignal.timeout(20_000),
    });
    await requireStorageSuccess(response, 'upload');
    return;
  }

  const storagePath = localStoragePath(storageKey);
  await mkdir(storageDirectory, { recursive: true, mode: 0o700 });
  await writeFile(storagePath, body, { flag: 'wx', mode: 0o600 });
}

export async function readPrivateDocument(storageKey: string) {
  if (config.SUPABASE_URL && config.SUPABASE_SECRET_KEY) {
    const response = await fetch(storageObjectUrl(storageKey), {
      headers: storageHeaders(),
      signal: AbortSignal.timeout(20_000),
    });
    await requireStorageSuccess(response, 'download');
    return Buffer.from(await response.arrayBuffer());
  }

  return readFile(localStoragePath(storageKey));
}

export async function deletePrivateDocument(storageKey: string) {
  if (config.SUPABASE_URL && config.SUPABASE_SECRET_KEY) {
    const response = await fetch(storageBucketUrl(), {
      method: 'DELETE',
      headers: storageHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefixes: [storageKey] }),
      signal: AbortSignal.timeout(20_000),
    });
    await requireStorageSuccess(response, 'delete');
    return;
  }

  try {
    await unlink(localStoragePath(storageKey));
  } catch (error) {
    if (!isNodeError(error, 'ENOENT')) throw error;
  }
}

function storageObjectUrl(storageKey: string) {
  return `${storageBucketUrl()}/${encodeURIComponent(storageKey)}`;
}

function storageBucketUrl() {
  if (!config.SUPABASE_URL || !config.SUPABASE_SECRET_KEY) {
    throw new Error('Private Supabase Storage is not configured');
  }
  return `${config.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/${encodeURIComponent(config.SUPABASE_STORAGE_BUCKET)}`;
}

function storageHeaders(extra: Record<string, string> = {}) {
  const secretKey = config.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error('Private Supabase Storage is not configured');
  }
  return {
    apikey: secretKey,
    Authorization: `Bearer ${secretKey}`,
    ...extra,
  };
}

async function requireStorageSuccess(response: Response, operation: string) {
  if (!response.ok) {
    throw new Error(`Private document ${operation} failed (storage HTTP ${response.status})`);
  }
}

function localStoragePath(storageKey: string) {
  return resolve(storageDirectory, storageKey);
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
