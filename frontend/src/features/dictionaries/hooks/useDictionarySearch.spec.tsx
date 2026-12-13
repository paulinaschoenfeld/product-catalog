import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDictionarySearch } from './useDictionarySearch';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
it('debounces bounded server searches, cancels old requests and resets on dictionary changes', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((path: string, options?: RequestInit) =>
        path.includes('search=North')
            ? new Promise<Response>((_, reject) => {
                  options?.signal?.addEventListener('abort', () =>
                      reject(new DOMException('Aborted', 'AbortError')),
                  );
              })
            : Promise.resolve(new Response('{"content":[]}')),
    );
    vi.stubGlobal('fetch', fetch);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result, rerender } = renderHook(({ id }) => useDictionarySearch(id), {
        initialProps: { id: 1 },
        wrapper,
    });
    await act(async () => {
        await Promise.resolve();
    });
    act(() => result.current.setText('North'));
    expect(fetch.mock.calls.some(([path]) => path.includes('search=North'))).toBe(false);
    await act(async () => vi.advanceTimersByTime(300));
    expect(fetch.mock.calls.at(-1)?.[0]).toBe(
        '/api/dictionaries/1/values?search=North&page=0&size=20',
    );
    const signal = fetch.mock.calls.at(-1)?.[1]?.signal;
    await act(async () => rerender({ id: 2 }));
    expect(signal?.aborted).toBe(true);
    expect(result.current.text).toBe('');
    await act(async () => rerender({ id: 1 }));
    expect(result.current.text).toBe('');
    client.clear();
});
