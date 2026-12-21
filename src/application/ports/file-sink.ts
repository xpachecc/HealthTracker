// Port (spec 001; completed by spec 007 B1): hands a file to the OS share sheet or a download. Implemented by
// `infra/file-sink.ts`. File names never contain health data (spec 007 B1).
export type FileSinkResult = 'shared' | 'downloaded' | 'cancelled';

export interface SinkFile {
  name: string;
  mime: string;
  blob: Blob;
}

export interface FileSink {
  /** `'cancelled'` when the user dismisses the share sheet (`AbortError`); any other failure rejects. */
  save(file: SinkFile): Promise<FileSinkResult>;
}
