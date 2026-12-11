import crypto from 'node:crypto';

const EPHEMERAL_DATA_KEY = crypto.randomBytes(32);
const EPHEMERAL_EBM_SECRET = crypto.randomBytes(32);

function getEncryptionKey(): Buffer {
  const env = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (env && env.length >= 16) {
    return crypto.createHash('sha256').update(env).digest();
  }
  return EPHEMERAL_DATA_KEY;
}

function getEbmSecret(): Buffer {
  const env = process.env.EBM_SIGNING_SECRET?.trim();
  if (env && env.length >= 16) {
    return crypto.createHash('sha256').update(env).digest();
  }
  return EPHEMERAL_EBM_SECRET;
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function encryptField(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aes256gcm:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptField(payload: string): string | null {
  if (!payload.startsWith('aes256gcm:')) return null;
  const parts = payload.split(':');
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const data = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function signEbmPayload(canonicalFiscalString: string): {
  receiptSignature: string;
  internalData: string;
} {
  const hmac = crypto
    .createHmac('sha256', getEbmSecret())
    .update(canonicalFiscalString)
    .digest('hex')
    .toUpperCase();
  const receiptSignature = `${hmac.slice(0, 4)}-${hmac.slice(4, 8)}-${hmac.slice(8, 12)}-${hmac.slice(12, 16)}`;
  const internalData = hmac.slice(16, 40);
  return { receiptSignature, internalData };
}

export function getCryptoStatus(): {
  encryptionConfigured: boolean;
  ebmSigningConfigured: boolean;
} {
  return {
    encryptionConfigured: Boolean(process.env.DATA_ENCRYPTION_KEY && process.env.DATA_ENCRYPTION_KEY.trim().length >= 16),
    ebmSigningConfigured: Boolean(process.env.EBM_SIGNING_SECRET && process.env.EBM_SIGNING_SECRET.trim().length >= 16),
  };
}
