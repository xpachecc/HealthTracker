// Spec 007 B1 (AC1/AC4/AC6): share sheet when files can be shared, else download; AbortError → cancelled; other
// failures reject.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFileSink } from './file-sink';

const file = { name: 'healthtracker-backup-2026-10-24.json', mime: 'application/json', blob: new Blob(['{}']) };

function downloadEnv() {
  const anchor = { href: '', download: '', rel: '', click: vi.fn(), remove: vi.fn() };
  const document = { createElement: vi.fn(() => anchor), body: { append: vi.fn() } } as unknown as Document;
  const url = { createObjectURL: vi.fn(() => 'blob:app/1'), revokeObjectURL: vi.fn() };
  return { anchor, document, url };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('FileSink adapter', () => {
  it('shares a File with the given name and type when navigator.canShare({files}) is true', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => undefined);
    const canShare = vi.fn<(data?: ShareData) => boolean>(() => true);
    const { document, url } = downloadEnv();
    const sink = createFileSink({ navigator: { canShare, share }, document, url });

    expect(await sink.save(file)).toBe('shared');
    const shared = share.mock.calls[0]?.[0].files?.[0];
    expect(shared?.name).toBe(file.name);
    expect(shared?.type).toBe('application/json');
    expect(url.createObjectURL).not.toHaveBeenCalled();
  });

  it('treats a dismissed share sheet (AbortError) as cancelled', async () => {
    const share = vi.fn(async () => Promise.reject(new DOMException('dismissed', 'AbortError')));
    const sink = createFileSink({ navigator: { canShare: () => true, share }, ...downloadEnv() });
    expect(await sink.save(file)).toBe('cancelled');
  });

  it('rejects on any other share failure', async () => {
    const share = vi.fn(async () => Promise.reject(new DOMException('no activation', 'NotAllowedError')));
    const sink = createFileSink({ navigator: { canShare: () => true, share }, ...downloadEnv() });
    await expect(sink.save(file)).rejects.toMatchObject({ name: 'NotAllowedError' });
  });

  it.each([
    ['canShare is false', { canShare: () => false, share: vi.fn() }],
    ['canShare is missing', { share: vi.fn() }],
    [
      'canShare throws',
      {
        canShare: () => {
          throw new TypeError('bad');
        },
        share: vi.fn(),
      },
    ],
  ])('downloads through an anchor and revokes the URL when %s', async (_label, navigator) => {
    vi.useFakeTimers();
    const { anchor, document, url } = downloadEnv();
    const sink = createFileSink({ navigator, document, url });

    expect(await sink.save(file)).toBe('downloaded');
    expect(anchor).toMatchObject({ href: 'blob:app/1', download: file.name });
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(navigator.share).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(url.revokeObjectURL).toHaveBeenCalledWith('blob:app/1');
  });

  it('rejects when the download cannot be started', async () => {
    vi.useFakeTimers();
    const { document, url } = downloadEnv();
    url.createObjectURL.mockImplementation(() => {
      throw new Error('quota');
    });
    await expect(createFileSink({ navigator: {}, document, url }).save(file)).rejects.toThrow('quota');
  });
});
