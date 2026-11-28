import * as Crypto from 'expo-crypto';

/** RFC 4122 v4 id — same id is used on the phone and in the database */
export function newId(): string {
  return Crypto.randomUUID();
}

export function isUuid(v?: string | null): boolean {
  return !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
