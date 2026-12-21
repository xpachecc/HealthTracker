import type { IdGenerator } from '../application/ports/ids';

/** UUID v4 via WebCrypto (secure context guaranteed for the installed PWA). */
export const cryptoIds: IdGenerator = {
  uuid: () => crypto.randomUUID(),
};
