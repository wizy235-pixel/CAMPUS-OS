import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';

const sessionLifetimeSeconds = 60 * 60 * 24 * 14;
const keyLength = 64;
const scryptCost = 16_384;

export type SessionMaterial = {
  id: string;
  token: string;
  tokenHash: string;
  expiresAt: Date;
};

export function newSessionMaterial(): SessionMaterial {
  const token = randomBytes(32).toString('base64url');
  return {
    id: randomUUID(),
    token,
    tokenHash: hashSessionToken(token),
    expiresAt: new Date(Date.now() + sessionLifetimeSeconds * 1000),
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = await deriveKey(password, salt);
  return `scrypt$${scryptCost}$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  const [algorithm, cost, saltHex, keyHex, extra] = passwordHash.split('$');
  if (
    algorithm !== 'scrypt' ||
    cost !== String(scryptCost) ||
    extra !== undefined ||
    !saltHex ||
    !/^[0-9a-f]{32}$/i.test(saltHex) ||
    !keyHex ||
    !/^[0-9a-f]{128}$/i.test(keyHex)
  ) {
    return false;
  }

  const expectedKey = Buffer.from(keyHex, 'hex');
  const actualKey = await deriveKey(password, Buffer.from(saltHex, 'hex'));
  return timingSafeEqual(expectedKey, actualKey);
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      keyLength,
      { N: scryptCost, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}
