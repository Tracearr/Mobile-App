import type { EncryptedPushPayload } from '@tracearr/shared';
import { decryptPushPayload, isEncryptionAvailable } from './crypto';

type PushData = Record<string, unknown> | null | undefined;

export function isEncrypted(data: unknown): data is EncryptedPushPayload {
  return (
    typeof data === 'object' &&
    data !== null &&
    'v' in data &&
    data.v === 1 &&
    'iv' in data &&
    typeof data.iv === 'string' &&
    'ct' in data &&
    typeof data.ct === 'string' &&
    'tag' in data &&
    typeof data.tag === 'string'
  );
}

/** The data a push carried, decrypted when it needs to be. Data that will not decrypt comes back as sent. */
export async function readPushData(data: PushData): Promise<PushData> {
  if (!isEncrypted(data) || !isEncryptionAvailable()) return data;
  return decryptPushPayload(data).catch(() => data);
}
