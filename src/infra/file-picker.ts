// FilePicker adapter (spec 007 B1): a transient `<input type="file">`. Resolves with the chosen file, or `undefined`
// when the dialog is dismissed (`cancel` event) or nothing was chosen.
import type { FilePicker } from '../application/ports/file-picker';

export interface FilePickerEnvironment {
  document?: Document;
}

export function createFilePicker(env: FilePickerEnvironment = {}): FilePicker {
  return {
    pick(accept) {
      const doc = env.document ?? document;
      return new Promise<File | undefined>((resolve) => {
        const input = doc.createElement('input');
        input.type = 'file';
        input.accept = accept;
        input.hidden = true;
        const finish = (file: File | undefined) => {
          input.remove();
          resolve(file);
        };
        input.addEventListener('change', () => finish(input.files?.[0] ?? undefined), { once: true });
        input.addEventListener('cancel', () => finish(undefined), { once: true });
        doc.body.append(input);
        input.click();
      });
    },
  };
}
