import assert from 'node:assert/strict';
import { after, test } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.SUPABASE_URL = 'https://campusos-test.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'test-only-secret-key';
process.env.SUPABASE_STORAGE_BUCKET = 'campusos-private-documents';

const { deletePrivateDocument, readPrivateDocument, storePrivateDocument } = await import(
  '../src/storage/privateDocuments.js'
);
const originalFetch = globalThis.fetch;

after(() => {
  globalThis.fetch = originalFetch;
});

test('uploads documents to the private bucket with server-only credentials', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(null, { status: 200 });
  };

  const fileId = 'c0a80123-4567-489a-bcde-1234567890ab';
  await storePrivateDocument(fileId, Buffer.from('%PDF-test'), 'application/pdf');

  assert.equal(
    requestUrl,
    `https://campusos-test.supabase.co/storage/v1/object/campusos-private-documents/${fileId}`,
  );
  const headers = new Headers(requestInit?.headers);
  assert.equal(requestInit?.method, 'POST');
  assert.equal(headers.get('authorization'), 'Bearer test-only-secret-key');
  assert.equal(headers.get('x-upsert'), 'true');
  assert.equal(headers.get('content-type'), 'application/pdf');
});

test('downloads and removes objects using private storage endpoints', async () => {
  const requests: Array<{ url: string; method: string; body: BodyInit | null | undefined }> = [];
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method ?? 'GET',
      body: init?.body,
    });
    return init?.method === 'DELETE'
      ? new Response(null, { status: 200 })
      : new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
  };

  const fileId = 'c0a80123-4567-489a-bcde-1234567890ab';
  const body = await readPrivateDocument(fileId);
  await deletePrivateDocument(fileId);

  assert.deepEqual(body, Buffer.from('%PDF'));
  assert.equal(requests[0]?.method, 'GET');
  assert.equal(requests[1]?.method, 'DELETE');
  assert.equal(requests[1]?.url, 'https://campusos-test.supabase.co/storage/v1/object/campusos-private-documents');
  assert.deepEqual(JSON.parse(String(requests[1]?.body)), { prefixes: [fileId] });
});

test('reports remote storage failures without hiding the HTTP status', async () => {
  globalThis.fetch = async () => new Response(null, { status: 503 });

  await assert.rejects(
    storePrivateDocument('c0a80123-4567-489a-bcde-1234567890ab', Buffer.from('file'), 'image/png'),
    /storage HTTP 503/,
  );
});
