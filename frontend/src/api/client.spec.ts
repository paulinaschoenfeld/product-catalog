import { afterEach, expect, it, vi } from 'vitest';
import { get, post, put, ApiError } from './client';
import { fetchProducts } from '../features/products/api';
import { defaults } from '../features/products/utils/listParams';
import { fetchDictionaryValue, fetchDictionaryValues } from '../features/dictionaries/api';
afterEach(() => vi.unstubAllGlobals());
it.each([post, put])('shares JSON writes and ProblemDetail handling', async (write) => {
    const fetch = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"id":9}'))
        .mockResolvedValueOnce(new Response('{"errors":{"name":"Invalid"}}', { status: 400 }));
    vi.stubGlobal('fetch', fetch);
    expect(await write('/api/resource', { name: 'Example' })).toEqual({ id: 9 });
    expect(fetch.mock.calls[0][1]).toMatchObject({
        body: '{"name":"Example"}',
        headers: { 'Content-Type': 'application/json' },
    });
    await expect(write('/api/resource', {})).rejects.toMatchObject({
        status: 400,
        problem: { errors: { name: 'Invalid' } },
    });
});

it('builds a parameterized product request and passes cancellation', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ content: [] })));
    vi.stubGlobal('fetch', fetch);
    const controller = new AbortController();
    await fetchProducts(
        {
            ...defaults,
            search: '000%_&',
            categoryId: 5,
            status: 'DRAFT',
            attributeCode: 'brand',
            dictionaryValueId: 8,
            direction: 'desc',
            sort: 'updatedAt',
            page: 2,
            size: 50,
        },
        controller.signal,
    );
    const url = new URL(fetch.mock.calls[0][0] as string, 'http://example.test');
    expect(url.pathname).toBe('/api/products');
    expect(Object.fromEntries(url.searchParams)).toEqual({
        search: '000%_&',
        categoryId: '5',
        status: 'DRAFT',
        attributeCode: 'brand',
        dictionaryValueId: '8',
        direction: 'desc',
        sort: 'updatedAt',
        page: '2',
        size: '50',
    });
    expect(fetch.mock.calls[0][1].signal).toBe(controller.signal);
});

it('bounds dictionary searches and retrieves selected values directly', async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetch);
    await fetchDictionaryValues(7, 'A & B');
    await fetchDictionaryValue(7, 50001);
    expect(fetch.mock.calls[0][0]).toBe('/api/dictionaries/7/values?search=A+%26+B&page=0&size=20');
    expect(fetch.mock.calls[1][0]).toBe('/api/dictionaries/7/values/50001');
});

it('preserves ProblemDetail and HTTP status', async () => {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
            new Response(
                JSON.stringify({
                    detail: 'Invalid category',
                    errors: { categoryId: 'Missing' },
                }),
                { status: 400 },
            ),
        ),
    );
    await expect(get('/api/products')).rejects.toMatchObject({
        status: 400,
        message: 'Invalid category',
        problem: { errors: { categoryId: 'Missing' } },
    });
});

it('handles proxy errors without JSON', async () => {
    vi.stubGlobal(
        'fetch',
        vi
            .fn()
            .mockResolvedValue(
                new Response('Unavailable', { status: 502, statusText: 'Bad Gateway' }),
            ),
    );
    await expect(get('/api/products')).rejects.toBeInstanceOf(ApiError);
});
