// Spec 007 B1: FilePicker resolves with the chosen file, or undefined when the dialog is dismissed.
import { describe, expect, it, vi } from 'vitest';
import { createFilePicker } from './file-picker';

function fakeDocument() {
  const input = Object.assign(new EventTarget(), {
    type: '',
    accept: '',
    hidden: false,
    files: null as File[] | null,
    click: vi.fn(),
    remove: vi.fn(),
  });
  const document = { createElement: vi.fn(() => input), body: { append: vi.fn() } } as unknown as Document;
  return { input, document };
}

describe('FilePicker adapter', () => {
  it('opens a file input with the accept filter and resolves with the chosen file', async () => {
    const { input, document } = fakeDocument();
    const picked = createFilePicker({ document }).pick('application/json,.json');
    expect(input).toMatchObject({ type: 'file', accept: 'application/json,.json', hidden: true });
    expect(input.click).toHaveBeenCalledTimes(1);

    const file = new File(['{}'], 'backup.json');
    input.files = [file];
    input.dispatchEvent(new Event('change'));
    expect(await picked).toBe(file);
    expect(input.remove).toHaveBeenCalled();
  });

  it('resolves undefined when the dialog is cancelled', async () => {
    const { input, document } = fakeDocument();
    const picked = createFilePicker({ document }).pick('.json');
    input.dispatchEvent(new Event('cancel'));
    expect(await picked).toBeUndefined();
    expect(input.remove).toHaveBeenCalled();
  });

  it('resolves undefined when change fires with no file', async () => {
    const { input, document } = fakeDocument();
    const picked = createFilePicker({ document }).pick('.json');
    input.files = [];
    input.dispatchEvent(new Event('change'));
    expect(await picked).toBeUndefined();
  });
});
