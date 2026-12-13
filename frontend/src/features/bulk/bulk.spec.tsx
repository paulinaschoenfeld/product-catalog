import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ProductListPage } from '../products/ProductListPage';
import { NotificationProvider } from '../../shared/components/NotificationProvider';
import { BulkUpdateDialog } from './components/BulkUpdateDialog';
import { actualFilter } from './utils/bulk';
import { defaults } from '../products/utils/listParams';
import type { BulkUpdateResponse, BulkScope } from './types/bulk';

const definitions = [
    { code: 'note', name: 'note', type: 'TEXT', multiValued: true, dictionaryId: null },
    { code: 'amount', name: 'amount', type: 'NUMBER', multiValued: false, dictionaryId: null },
    { code: 'flag', name: 'flag', type: 'BOOLEAN', multiValued: false, dictionaryId: null },
    { code: 'colour', name: 'colour', type: 'DICTIONARY', multiValued: true, dictionaryId: 1 },
];
const success: BulkUpdateResponse = { total: 2, updated: 2, skipped: 0, failed: 0, problems: [] };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());

const setup = (scope?: BulkScope, write: () => Promise<Response> = async () => json(success)) => {
    const fetcher = vi.fn(async (input: string, options?: RequestInit): Promise<Response> => {
        const url = new URL(input, 'http://localhost');
        if (options?.method === 'POST' && url.pathname === '/api/products/bulk-update')
            return write();
        if (options?.method === 'POST')
            return json({ id: 9, dictionaryId: 1, value: 'New colour' });
        if (url.pathname === '/api/categories')
            return json([{ id: 1, name: 'Books', children: [] }]);
        if (url.pathname === '/api/attributes')
            return json(url.searchParams.has('type') ? [definitions[3]] : definitions);
        if (/\/values\/\d+$/.test(url.pathname))
            return json({ id: 1, dictionaryId: 1, value: 'Red' });
        if (url.pathname.includes('/values'))
            return json({
                content: [{ id: 1, dictionaryId: 1, value: 'Red' }],
                totalElements: 1,
                totalPages: 1,
                page: 0,
                size: 20,
            });
        const page = Number(url.searchParams.get('page') ?? 0);
        return json({
            content: Array.from({ length: 2 }, (_, i) => ({
                ean: '00' + (page * 2 + i + 1),
                name: 'Product ' + (page * 2 + i + 1),
                categoryId: 1,
                categoryPath: [{ id: 1, name: 'Books' }],
                status: 'DRAFT',
                updatedAt: '2026-01-01T00:00:00Z',
                requiredAttributes: 0,
                populatedRequiredAttributes: 0,
            })),
            totalElements: 6,
            totalPages: 3,
            size: 2,
            page,
        });
    });
    vi.stubGlobal('fetch', fetcher);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const completed = vi.fn();
    const router = createMemoryRouter(
        [
            {
                path: '/products',
                element: scope ? (
                    <BulkUpdateDialog
                        scope={scope}
                        ready
                        onClose={() => undefined}
                        onComplete={completed}
                    />
                ) : (
                    <ProductListPage />
                ),
            },
            { path: '/products/new', element: <div>New page</div> },
        ],
        { initialEntries: ['/products?size=2'] },
    );
    render(
        <QueryClientProvider client={client}>
            <NotificationProvider>
                <RouterProvider router={router} />
            </NotificationProvider>
        </QueryClientProvider>,
    );
    return {
        fetcher,
        client,
        invalidate,
        completed,
        router,
        writes: () =>
            fetcher.mock.calls.filter(
                ([, options]) =>
                    options?.method === 'POST' && String(options.body).includes('attributeCode'),
            ),
    };
};
const explicit: BulkScope = {
    selection: { mode: 'EXPLICIT', eans: ['001', '002'] },
    summary: 'Two selected products',
};
const choose = async (label: string, option: string) => {
    const boolean = screen.queryByRole('switch', { name: label });
    if (boolean) {
        if (option === 'No' && !boolean.hasAttribute('checked')) {
            const setNo = screen.queryByRole('button', { name: 'Set No' });
            if (setNo) fireEvent.click(setNo);
            else if ((boolean as HTMLInputElement).checked) fireEvent.click(boolean);
        } else if (option === 'Yes' && !(boolean as HTMLInputElement).checked)
            fireEvent.click(boolean);
        return;
    }
    fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
    fireEvent.click(await screen.findByRole('option', { name: option }));
};
const attribute = async (name: string) => {
    await screen.findByRole('combobox', { name: 'Attribute to update' });
    await choose('Attribute to update', name);
};
const confirm = () =>
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm replacing/ }));
const update = async () => {
    const button = screen.getByRole('button', { name: 'Update products' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
};

it('selects rows and a whole page, retains off-page EANs and permits deselection', async () => {
    setup();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    expect(await screen.findByText('1 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
    await screen.findByText('Product 3');
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(await screen.findByText('3 selected')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    expect(await screen.findByText('2 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to previous page' }));
    await screen.findByText('Product 1');
    expect(screen.getAllByRole('checkbox')[1]).toBeChecked();
});

it('selects matching products without requesting IDs and locks individual exclusions', async () => {
    const { fetcher } = setup();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getByRole('button', { name: 'Select all 6 matching products' }));
    expect(screen.getByText(/6 selected — all matching/)).toBeInTheDocument();
    screen.getAllByRole('checkbox').forEach((checkbox) => expect(checkbox).toBeDisabled());
    screen.getAllByRole('checkbox').forEach((checkbox) => expect(checkbox).toBeChecked());
    expect(fetcher.mock.calls.filter(([url]) => url.startsWith('/api/products'))).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.getByRole('button', { name: 'Bulk update' })).toBeDisabled();
});

it('preserves selection on sort and clears it only when committed filtering changes', async () => {
    setup();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    fireEvent.click(screen.getByRole('columnheader', { name: /Product name/ }));
    expect(await screen.findByText('1 selected')).toBeInTheDocument();
    await choose('Status', 'Active');
    await waitFor(() => expect(screen.queryByText('1 selected')).not.toBeInTheDocument());
});

it('keeps canonical filters separate from sorting, pagination and an uncommitted dictionary criterion', () => {
    expect(actualFilter({ ...defaults, attributeCode: 'colour', page: 9, size: 100 })).toEqual({});
    expect(
        actualFilter({
            ...defaults,
            search: 'Book',
            attributeCode: 'colour',
            dictionaryValueId: 1,
            status: 'DRAFT',
        }),
    ).toEqual({ search: 'Book', status: 'DRAFT', attributeCode: 'colour', dictionaryValueId: 1 });
});

it('validates on blur, corrects errors and sends explicit leading-zero EANs with repeated text values', async () => {
    const { writes, invalidate, completed } = setup(explicit);
    await attribute('Note — TEXT | Multiple values');
    const input = screen.getByRole('textbox', { name: 'Note' });
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    expect(await screen.findByText('Enter a nonblank text value.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'One' } });
    await waitFor(() =>
        expect(screen.queryByText('Enter a nonblank text value.')).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add another value' }));
    expect(screen.getByRole('button', { name: 'Update products' })).toBeDisabled();
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Note' })[1], {
        target: { value: 'Two' },
    });
    confirm();
    await update();
    await screen.findByText('Total products: 2');
    expect(JSON.parse(String(writes()[0][1]?.body))).toEqual({
        mode: 'EXPLICIT',
        eans: ['001', '002'],
        attributeCode: 'note',
        values: [
            { attributeCode: 'note', textValue: 'One' },
            { attributeCode: 'note', textValue: 'Two' },
        ],
    });
    expect(completed).toHaveBeenCalledOnce();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['products'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['product'] });
    expect(screen.getAllByText('All selected products were updated.')).toHaveLength(2);
});

it.each(['0', '9007199254740993.123456789'])(
    'serializes decimal %s without rounding',
    async (value) => {
        const { writes } = setup(explicit);
        await attribute('Amount — NUMBER | Single value');
        fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value } });
        confirm();
        await update();
        await screen.findByText('Total products: 2');
        expect(String(writes()[0][1]?.body)).toContain('"numberValue":' + value);
    },
);

it('requires a conscious boolean choice, preserves false and resets values on attribute change', async () => {
    const { writes } = setup(explicit);
    await attribute('Note — TEXT | Multiple values');
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), {
        target: { value: 'Discard' },
    });
    await attribute('Flag — BOOLEAN | Single value');
    expect(screen.getByRole('button', { name: 'Update products' })).toBeDisabled();
    await choose('Flag', 'No');
    confirm();
    await update();
    await screen.findByText('Total products: 2');
    expect(String(writes()[0][1]?.body)).toContain('"booleanValue":false');
    expect(String(writes()[0][1]?.body)).not.toContain('Discard');
});

it('uses searchable dictionary chips and creates a value inline without losing prior selections', async () => {
    const { writes } = setup(explicit);
    await attribute('Colour — DICTIONARY | Multiple values');
    await choose('Colour', 'Red');
    fireEvent.click(screen.getByRole('button', { name: 'Create dictionary value' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New value' }), {
        target: { value: 'New colour' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add value' }));
    await waitFor(() =>
        expect(screen.queryByRole('textbox', { name: 'New value' })).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Red')).toBeInTheDocument();
    confirm();
    await update();
    await screen.findByText('Total products: 2');
    const body = JSON.parse(String(writes()[0][1]?.body));
    expect(body.values).toEqual([
        { attributeCode: 'colour', dictionaryValueId: 1 },
        { attributeCode: 'colour', dictionaryValueId: 9 },
    ]);
});

it('requires extra confirmation for the whole catalog and sends FILTERED without EANs', async () => {
    const { writes } = setup({
        selection: { mode: 'FILTERED', filter: {}, estimatedCount: 6 },
        summary: 'Entire catalog',
    });
    await attribute('Amount — NUMBER | Single value');
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '0' } });
    confirm();
    expect(screen.getByRole('button', { name: 'Update products' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm updating all/ }));
    await update();
    await screen.findByText('Total products: 2');
    expect(JSON.parse(String(writes()[0][1]?.body))).toMatchObject({
        mode: 'FILTERED',
        filter: {},
    });
    expect(String(writes()[0][1]?.body)).not.toContain('eans');
});

it('distinguishes the filter attribute from the replacement attribute', async () => {
    const { writes } = setup({
        selection: {
            mode: 'FILTERED',
            filter: { attributeCode: 'colour', dictionaryValueId: 1 },
            estimatedCount: 2,
        },
        summary: 'Colour=Red',
    });
    await attribute('Amount — NUMBER | Single value');
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '0' } });
    confirm();
    await update();
    await screen.findByText('Total products: 2');
    expect(JSON.parse(String(writes()[0][1]?.body))).toMatchObject({
        attributeCode: 'amount',
        filter: { attributeCode: 'colour', dictionaryValueId: 1 },
    });
});

it('blocks duplicate writes, closing and internal navigation while pending', async () => {
    let finish!: (response: Response) => void;
    const { writes, router } = setup(
        explicit,
        () =>
            new Promise((resolve) => {
                finish = resolve;
            }),
    );
    await attribute('Amount — NUMBER | Single value');
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '0' } });
    confirm();
    await update();
    expect(await screen.findByText(/Updating products. This synchronous/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Updating products…' }));
    await act(async () => {
        await router.navigate('/products/new');
    });
    expect(router.state.location.pathname).toBe('/products');
    expect(writes()).toHaveLength(1);
    await act(async () => finish(json(success)));
});

it.each([
    {
        ...success,
        total: 7,
        updated: 2,
        skipped: 2,
        failed: 3,
        problems: [
            'NOT_FOUND',
            'NOT_APPLICABLE',
            'VALIDATION',
            'VERSION_CONFLICT',
            'WRITE_ERROR',
        ].map((reason) => ({ reason, count: 1, examples: ['001'] })),
    } as BulkUpdateResponse,
    { total: 0, updated: 0, skipped: 0, failed: 0, problems: [] },
    {
        total: 1,
        updated: 0,
        skipped: 0,
        failed: 1,
        problems: [{ reason: 'WRITE_ERROR' as const, count: 1, examples: [] }],
    },
])('keeps a detailed final summary for outcome $total/$updated', async (result) => {
    setup(explicit, async () => json(result));
    await attribute('Amount — NUMBER | Single value');
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '0' } });
    confirm();
    await update();
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByText('Total products: ' + result.total);
    expect(within(dialog).getByText('Updated: ' + result.updated)).toBeInTheDocument();
    if (result.problems.length === 5) {
        expect(within(dialog).getAllByText(/Example EANs \(sample only\)/)).toHaveLength(5);
        expect(within(dialog).getByText(/Product was modified concurrently/)).toBeInTheDocument();
    }
});

it('maps indexed 400 errors to submitted values and lets corrections remove the error', async () => {
    setup(explicit, async () =>
        json(
            {
                detail: 'Invalid replacement',
                errors: { 'values[0].attributeCode': 'Invalid supplied value' },
            },
            400,
        ),
    );
    await attribute('Amount — NUMBER | Single value');
    const input = screen.getByRole('textbox', { name: 'Amount' });
    fireEvent.change(input, { target: { value: '0' } });
    confirm();
    await update();
    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
    fireEvent.change(input, { target: { value: '1' } });
    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'false'));
});

it('reports an unknown network outcome, invalidates caches and never retries automatically', async () => {
    const { writes, invalidate, completed } = setup(explicit, async () => {
        throw new TypeError('Network failed');
    });
    await attribute('Amount — NUMBER | Single value');
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '0' } });
    confirm();
    await update();
    expect(
        await within(screen.getByRole('dialog')).findByText(/The operation outcome is unknown/),
    ).toBeInTheDocument();
    expect(writes()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Update products' })).toBeDisabled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['product'] });
    expect(completed).toHaveBeenCalledOnce();
});

it('blocks a captured scope after browser navigation changes the filter', async () => {
    const { router } = setup();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Bulk update' }));
    await attribute('Flag — BOOLEAN | Single value');
    fireEvent.click(screen.getByRole('button', { name: 'Set No' }));
    confirm();
    await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Update products' })).toBeEnabled(),
    );
    await act(async () => {
        await router.navigate('/products?status=ACTIVE');
    });
    await screen.findByText(
        'Selection criteria changed. Close and reopen Bulk update to review the current scope.',
    );
    expect(screen.getByRole('button', { name: 'Update products' })).toBeDisabled();
});

it('requires a boolean value again after clearing false in bulk', async () => {
    setup(explicit);
    await attribute('Flag — BOOLEAN | Single value');
    fireEvent.click(screen.getByRole('button', { name: 'Set No' }));
    confirm();
    await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Update products' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear value' }));
    expect(screen.getByText('Not set')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update products' })).toBeDisabled();
});

it('captures readable category, status, attribute and dictionary names', async () => {
    setup();
    await screen.findByText('Product 1');
    await choose('Category', 'Books');
    await choose('Status', 'Active');
    await choose('Dictionary attribute', 'Colour');
    await choose('Dictionary value', 'Red');
    await waitFor(() =>
        expect(
            screen.getByRole('button', { name: 'Select all 6 matching products' }),
        ).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select all 6 matching products' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bulk update' }));
    const dialog = await screen.findByRole('dialog');
    expect(
        await within(dialog).findByText('Category: Books; Status: Active; Colour: Red'),
    ).toBeInTheDocument();
});

it('blocks selection and bulk opening on placeholder rows during pagination', async () => {
    const { fetcher } = setup();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    let finish!: (response: Response) => void;
    fetcher.mockImplementationOnce(
        () =>
            new Promise((resolve) => {
                finish = resolve;
            }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
    await screen.findByText('Updating results. Previous rows are shown for reference.');
    screen.getAllByRole('checkbox').forEach((checkbox) => expect(checkbox).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Bulk update' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Select all … matching/ })).toBeDisabled();
    await act(async () =>
        finish(json({ content: [], totalElements: 0, totalPages: 0, size: 2, page: 1 })),
    );
});

it('keeps selection during transient search typing, page-size changes and unfinished dictionary filtering', async () => {
    setup();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    await choose('Rows per page:', '20');
    expect(await screen.findByText('1 selected')).toBeInTheDocument();
    await choose('Dictionary attribute', 'Colour');
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search products' }), {
        target: { value: 'typing' },
    });
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('1 selected')).not.toBeInTheDocument());
});

it('refreshes a filter-affecting operation and keeps the existing out-of-range-page recovery', async () => {
    const { fetcher } = setup();
    await screen.findByText('Product 1');
    await choose('Dictionary attribute', 'Colour');
    await choose('Dictionary value', 'Red');
    await screen.findByText('Product 1');
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
    await screen.findByText('Product 3');
    fireEvent.click(screen.getByRole('button', { name: 'Select all 6 matching products' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bulk update' }));
    await attribute('Colour — DICTIONARY | Multiple values');
    await choose('Colour', 'Red');
    confirm();
    const original = fetcher.getMockImplementation()!;
    let updated = false;
    fetcher.mockImplementation(async (url, options) => {
        if (options?.method === 'POST' && url === '/api/products/bulk-update') updated = true;
        if (updated && url.startsWith('/api/products?'))
            return json({ content: [], totalElements: 0, totalPages: 0, size: 2, page: 1 });
        return original(url, options);
    });
    await update();
    await screen.findByText('Total products: 2');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await screen.findByText('No products found');
    expect(screen.getByRole('button', { name: 'Return to first page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bulk update' })).toBeDisabled();
});
