// Port (spec 007 B1): lets the user pick one file (restore). Implemented by `infra/file-picker.ts`.
export interface FilePicker {
  /** The chosen file, or `undefined` when the picker is dismissed. `accept` is an `<input accept>` value. */
  pick(accept: string): Promise<File | undefined>;
}
