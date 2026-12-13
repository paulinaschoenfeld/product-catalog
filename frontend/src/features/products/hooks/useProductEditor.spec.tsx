import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useProductEditor } from './useProductEditor';
import type { EffectiveAttribute } from '../../../types/attribute';

afterEach(() => vi.unstubAllGlobals());
it('ignores late category definitions and preserves values changed while loading', async () => {
    const pending = new Map<string, (response: Response) => void>();
    vi.stubGlobal(
        'fetch',
        vi.fn((path: string) => new Promise<Response>((resolve) => pending.set(path, resolve))),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useProductEditor(undefined, [], vi.fn()), { wrapper });
    const definition: EffectiveAttribute = {
        code: 'shared',
        name: 'Shared',
        type: 'TEXT',
        multiValued: false,
        required: false,
        dictionaryId: null,
    };
    act(() => {
        result.current.form.setValue('categoryId', 1);
        result.current.form.setValue('attributes', [
            { definition, values: [{ value: 'Initial', dictionary: null }] },
        ]);
    });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
        first = result.current.selectCategory(2);
    });
    act(() => {
        second = result.current.selectCategory(3);
        result.current.form.setValue('attributes.0.values.0.value', 'Latest local value');
    });
    await act(async () => {
        pending.get('/api/categories/3/attributes')!(new Response(JSON.stringify([definition])));
        await second;
    });
    expect(result.current.form.getValues('categoryId')).toBe(3);
    expect(result.current.form.getValues('attributes.0.values.0.value')).toBe('Latest local value');
    await act(async () => {
        pending.get('/api/categories/2/attributes')!(new Response('[]'));
        await first;
    });
    expect(result.current.form.getValues('categoryId')).toBe(3);
    expect(result.current.pendingCategory).toBeNull();
});
it('blocks saving during failed or pending category reads', async () => {
    let resolve!: (response: Response) => void;
    const fetch = vi.fn(
        () =>
            new Promise<Response>((done) => {
                resolve = done;
            }),
    );
    vi.stubGlobal('fetch', fetch);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useProductEditor(undefined, [], vi.fn()), { wrapper });
    let request!: Promise<void>;
    act(() => {
        request = result.current.selectCategory(2);
    });
    await act(async () =>
        result.current.save({
            ...result.current.form.getValues(),
            ean: '1',
            name: 'Test',
            categoryId: 1,
        }),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => {
        resolve(new Response('{}', { status: 500 }));
        await request;
    });
    expect(result.current.categoryError).toBeTruthy();
    await act(async () =>
        result.current.save({
            ...result.current.form.getValues(),
            ean: '1',
            name: 'Test',
            categoryId: 1,
        }),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
});
