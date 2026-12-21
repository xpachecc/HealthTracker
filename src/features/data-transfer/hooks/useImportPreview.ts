// Restore picker + preview state (spec 007 AC14–AC20, AC34): pick a file through the FilePicker port, then
// `ImportService.inspect` for the chosen mode (nothing is written). Changing the mode re-inspects the same file.
import { useCallback, useState } from 'react';
import { useServices } from '../../../app/providers';
import type { ImportMode } from '../../../domain/merge/validate';
import type { ImportPreview, ImportRejection } from '../../../application/transfer/import-service';

export const BACKUP_ACCEPT = 'application/json,.json';

export type PreviewState =
  | { status: 'closed' }
  | { status: 'reading' }
  | { status: 'done'; result: ImportPreview | ImportRejection; mode: ImportMode };

export function useImportPreview() {
  const { filePicker, services } = useServices();
  const [state, setState] = useState<PreviewState>({ status: 'closed' });
  const [file, setFile] = useState<File | undefined>(undefined);

  const inspect = useCallback(
    async (picked: File, mode: ImportMode) => {
      setState({ status: 'reading' });
      try {
        setState({ status: 'done', result: await services.import.inspect(picked, mode), mode });
      } catch {
        setState({ status: 'done', result: { kind: 'rejected', reason: 'invalid' }, mode });
      }
    },
    [services.import],
  );

  const pick = useCallback(async () => {
    const picked = await filePicker.pick(BACKUP_ACCEPT);
    if (picked === undefined) return;
    setFile(picked);
    await inspect(picked, 'replace');
  }, [filePicker, inspect]);

  const setMode = useCallback(
    (mode: ImportMode) => {
      if (file !== undefined) void inspect(file, mode);
    },
    [file, inspect],
  );

  const close = useCallback(() => {
    setState({ status: 'closed' });
    setFile(undefined);
  }, []);

  return { state, pick, setMode, close };
}
