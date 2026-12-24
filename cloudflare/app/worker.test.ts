// Plan 014, 1.1: which addresses open the app, and which don't.
import { describe, expect, it, vi } from 'vitest';
import worker from './worker';

const ask = async (path: string, init?: RequestInit) => {
  const fetch = vi.fn((request: Request) => Promise.resolve(new Response(new URL(request.url).pathname)));
  const response = await worker.fetch(new Request(`https://app.test${path}`, init), { ASSETS: { fetch } });
  return { status: response.status, body: await response.text(), served: fetch.mock.calls.length };
};

describe('the app server', () => {
  it.each(['/today', '/journal/2026-10-23', '/log/meal/new?type=drink'])('%s opens the app', async (path) => {
    expect(await ask(path)).toEqual({ status: 200, body: '/', served: 1 });
  });

  it.each(['/assets/index-old.js', '/sw-old.js', '/icons/none.png', '/api', '/api/state'])(
    '%s is a 404, never the app',
    async (path) => {
      expect(await ask(path)).toEqual({ status: 404, body: 'Not found', served: 0 });
    },
  );

  it('accepts only reads', async () => {
    expect(await ask('/today', { method: 'POST' })).toMatchObject({ status: 405, served: 0 });
  });
});
