// FileSink adapter (spec 007 B1, AC1/AC4/AC6): the OS share sheet when `navigator.canShare({files})` allows it,
// otherwise an anchor download through a temporary object URL. Dismissing the share sheet (`AbortError`) is a
// cancellation, not an error; any other failure rejects so the caller can show "Couldn't create the file…".
import type { FileSink } from '../application/ports/file-sink';

export interface FileSinkEnvironment {
  navigator?: Partial<Pick<Navigator, 'canShare' | 'share'>>;
  document?: Document;
  url?: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

function canShareFiles(nav: FileSinkEnvironment['navigator'], file: File): boolean {
  if (typeof nav?.canShare !== 'function' || typeof nav.share !== 'function') return false;
  try {
    return nav.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export function createFileSink(env: FileSinkEnvironment = {}): FileSink {
  return {
    async save({ name, mime, blob }) {
      const file = new File([blob], name, { type: mime });
      const nav = env.navigator ?? globalThis.navigator;
      if (canShareFiles(nav, file)) {
        try {
          // canShareFiles checked that `share` is a function.
          await nav?.share?.({ files: [file] });
          return 'shared';
        } catch (error) {
          if (isAbortError(error)) return 'cancelled';
          throw error;
        }
      }
      const doc = env.document ?? document;
      const urls = env.url ?? URL;
      const href = urls.createObjectURL(file);
      try {
        const anchor = doc.createElement('a');
        anchor.href = href;
        anchor.download = name;
        anchor.rel = 'noopener';
        doc.body.append(anchor);
        anchor.click();
        anchor.remove();
        return 'downloaded';
      } finally {
        // Give the browser a moment to start the download before releasing the URL.
        setTimeout(() => urls.revokeObjectURL(href), 1000);
      }
    },
  };
}
