import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ProductEditorPage } from './ProductEditorPage';
import { NotificationProvider } from '../../shared/components/NotificationProvider';
import type { EffectiveAttribute } from '../../types/attribute';

it('edits dictionary chips, preserves off-page selections and creates another value without losing selections', async () => {
    const { writes } = setup(
        true,
        async (body, method) =>
            method === 'POST'
                ? json({ id: 99, dictionaryId: 1, value: 'New brand' }, 201)
                : json({ ...original, ...body }),
        200,
        defs.map((a) => ({ ...a, multiValued: a.type === 'DICTIONARY' || a.multiValued })),
    );
    await screen.findByText('Saved brand');
    expect(screen.getAllByRole('combobox', { name: 'Brand' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Create dictionary value' })).toHaveLength(1);
    await choose('Brand', 'Option');
    expect(screen.getByText('Saved brand')).toBeInTheDocument();
    expect(screen.getByText('Option')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create dictionary value' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New value' }), {
        target: { value: 'New brand' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add value' }));
    await screen.findByText('Dictionary value created successfully.');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Saved brand')).toBeInTheDocument();
    expect(screen.getByText('New brand')).toBeInTheDocument();
    fireEvent.click(
        screen.getByText('Option').closest('.MuiChip-root')!.querySelector('.MuiChip-deleteIcon')!,
    );
    await waitFor(() => expect(screen.queryByText('Option')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('Returned to list');
    const payload = writes.mock.calls.find((call) => call[1] === 'PUT')![0];
    expect(payload.attributes).toEqual(
        expect.arrayContaining([
            { attributeCode: 'brand', dictionaryValueId: 50 },
            { attributeCode: 'brand', dictionaryValueId: 99 },
        ]),
    );
});

it('keeps a single repeatable input clearable without a Remove action and describes draft completeness', async () => {
    setup();
    await fillNew();
    expect(
        screen.queryByRole('button', { name: 'Remove Description value 1' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Draft allows missing required attributes/)).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Description *' });
    fireEvent.change(input, { target: { value: 'Text' } });
    await waitFor(() =>
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100'),
    );
    fireEvent.change(input, { target: { value: '' } });
    await waitFor(() =>
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0'),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
});

it('validates EAN on blur, keeps pasted input intact and clears the error while correcting', async () => {
    setup();
    const ean = await screen.findByRole('textbox', { name: 'EAN' });
    const save = screen.getByRole('button', { name: 'Save product' });
    expect(save).toBeDisabled();
    expect(ean).toHaveAttribute('required');
    expect(ean).toHaveAttribute('aria-invalid', 'false');
    fireEvent.change(ean, { target: { value: '12345678901234' } });
    expect(ean).toHaveValue('12345678901234');
    expect(ean).toHaveAttribute('aria-invalid', 'false');
    fireEvent.blur(ean);
    await waitFor(() => expect(ean).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Use 1 to 13 ASCII digits.')).toBeInTheDocument();
    expect(
        screen.queryByText('Please correct the highlighted fields before saving.'),
    ).not.toBeInTheDocument();
    ean.focus();
    fireEvent.change(ean, { target: { value: '000123' } });
    await waitFor(() => expect(ean).toHaveAttribute('aria-invalid', 'false'));
    expect(ean).toHaveFocus();
    expect(ean).toHaveValue('000123');
    expect(save).toBeDisabled();
});

it('validates name and category on blur and explains unavailable saving', async () => {
    setup();
    const name = await screen.findByRole('textbox', { name: 'Product name' });
    const category = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.change(name, { target: { value: '   ' } });
    fireEvent.blur(name);
    fireEvent.blur(category);
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'));
    await waitFor(() => expect(category).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByRole('button', { name: 'Save product' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save product' })).toHaveAccessibleDescription(
        /Enter a valid product name/,
    );
    fireEvent.change(name, { target: { value: 'Valid' } });
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'false'));
});

it('reports every invalid field and a Snackbar on an attempted submit with error navigation', async () => {
    const { writes } = setup();
    const name = await screen.findByRole('textbox', { name: 'Product name' });
    fireEvent.submit(name.closest('form')!);
    await screen.findByText('Please correct the highlighted fields before saving.');
    expect(screen.getByRole('button', { name: /EAN: Use 1 to 13/ })).toBeInTheDocument();
    expect(
        screen.getByRole('button', { name: /Product name: Enter a nonblank/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Category: Select a category/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to first error' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'EAN' })).toHaveFocus());
    fireEvent.click(screen.getByRole('button', { name: /Product name: Enter a nonblank/ }));
    await waitFor(() => expect(name).toHaveFocus());
    expect(writes).not.toHaveBeenCalled();
});

it('shows specific numeric errors, blocks invalid drafts and revalidates status changes', async () => {
    setup(
        false,
        undefined,
        200,
        defs.map((a) => ({ ...a, required: a.type === 'NUMBER' || a.type === 'TEXT' })),
    );
    await fillNew();
    const amount = screen.getByRole('textbox', { name: 'Amount *' });
    fireEvent.change(amount, { target: { value: '12x' } });
    fireEvent.blur(amount);
    await screen.findByText('Enter a valid number, for example 12.5.');
    expect(screen.getByRole('button', { name: 'Save product' })).toBeDisabled();
    await choose('Status', 'Active');
    await waitFor(() =>
        expect(screen.getByRole('textbox', { name: 'Description *' })).toHaveAttribute(
            'aria-invalid',
            'true',
        ),
    );
    expect(screen.getByText('Enter a valid number, for example 12.5.')).toBeInTheDocument();
    expect(
        screen.queryByText(
            'Enter a valid number, for example 12.5. Required to activate this product.',
        ),
    ).not.toBeInTheDocument();
    await choose('Status', 'Draft');
    await waitFor(() =>
        expect(screen.getByRole('textbox', { name: 'Description *' })).toHaveAttribute(
            'aria-invalid',
            'false',
        ),
    );
    expect(amount).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(amount, { target: { value: '0' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
});

it('lists all missing activation attributes and updates completeness after false and zero', async () => {
    setup(
        false,
        undefined,
        200,
        defs.map((a) => ({ ...a, required: true })),
    );
    await fillNew();
    await choose('Status', 'Active');
    await screen.findByText('Required attributes needing attention: 4.');
    const requiredList = screen.getByRole('list', {
        name: 'Required attributes needing attention',
    });
    expect(within(requiredList).getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(within(requiredList).getByRole('button', { name: /Amount: Missing value/ }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Amount *' })).toHaveFocus());
    for (const name of ['Description', 'Amount', 'Refurbished', 'Brand'])
        expect(
            screen.getByRole('button', { name: new RegExp(name + ' \\(value 1\\)') }),
        ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Amount \(value 1\)/ }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Amount *' })).toHaveFocus());
    fireEvent.change(screen.getByRole('textbox', { name: 'Description *' }), {
        target: { value: 'Valid' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount *' }), { target: { value: '0' } });
    await choose('Refurbished *', 'No');
    await choose('Brand *', 'Option');
    await waitFor(() =>
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100'),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
});

it('keeps basic and server EAN errors across category changes until EAN actually changes', async () => {
    setup(false, async () => json({ detail: 'Duplicate EAN' }, 409));
    await fillNew();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('A product with this EAN already exists.');
    const ean = screen.getByRole('textbox', { name: 'EAN' });
    fireEvent.blur(ean);
    const name = screen.getByRole('textbox', { name: 'Product name' });
    fireEvent.change(name, { target: { value: '  ' } });
    fireEvent.blur(name);
    await choose('Category', 'Second');
    await waitFor(() =>
        expect(screen.queryByRole('textbox', { name: 'Description *' })).not.toBeInTheDocument(),
    );
    expect(ean).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(name, { target: { value: 'Fixed name' } });
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'false'));
    expect(ean).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Save product' })).toBeDisabled();
    fireEvent.change(ean, { target: { value: '000456' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
});

it('retains backend attribute validation until that value changes', async () => {
    setup(true, async () => json({ errors: { 'attributes[0]': 'Rejected by server' } }, 400));
    await screen.findByRole('textbox', { name: 'Product name' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('Rejected by server');
    fireEvent.change(screen.getByRole('textbox', { name: 'Product name' }), {
        target: { value: 'Other name' },
    });
    fireEvent.blur(screen.getByRole('textbox', { name: 'Description *' }));
    expect(screen.getByText('Rejected by server')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Description *' }), {
        target: { value: 'Corrected' },
    });
    await waitFor(() => expect(screen.queryByText('Rejected by server')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
});

it('updates validation after removing invalid repeated values and after changing category', async () => {
    setup();
    await fillNew();
    fireEvent.change(screen.getByRole('textbox', { name: 'Description *' }), {
        target: { value: '  ' },
    });
    fireEvent.blur(screen.getByRole('textbox', { name: 'Description *' }));
    await screen.findByText('Enter a nonblank text value.');
    fireEvent.click(screen.getByRole('button', { name: 'Add another value' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Description value 1' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    await choose('Status', 'Active');
    await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Save product' })).toBeDisabled(),
    );
    await choose('Category', 'Second');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
});

const defs: EffectiveAttribute[] = [
    {
        code: 'text',
        name: 'Description',
        type: 'TEXT',
        required: true,
        multiValued: true,
        dictionaryId: null,
    },
    {
        code: 'number',
        name: 'Amount',
        type: 'NUMBER',
        required: false,
        multiValued: false,
        dictionaryId: null,
    },
    {
        code: 'flag',
        name: 'Refurbished',
        type: 'BOOLEAN',
        required: false,
        multiValued: false,
        dictionaryId: null,
    },
    {
        code: 'brand',
        name: 'Brand',
        type: 'DICTIONARY',
        required: false,
        multiValued: false,
        dictionaryId: 1,
    },
];
const original = {
    ean: '0001',
    name: 'Original',
    categoryId: 1,
    status: 'DRAFT',
    version: 7,
    updatedAt: '2026-01-01T00:00:00Z',
    categoryPath: [],
    requiredAttributes: 1,
    populatedRequiredAttributes: 1,
    attributes: [
        { attributeCode: 'text', textValue: 'Existing' },
        { attributeCode: 'brand', dictionaryValueId: 50, dictionaryValueLabel: 'Saved brand' },
    ],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const setup = (
    edit = false,
    write?: (body: Record<string, unknown>, method: string) => Promise<Response>,
    readStatus = 200,
    attributeDefinitions = defs,
) => {
    const writes = vi.fn(write ?? (async (body) => json({ ...original, ...body })));
    const fetch = vi.fn(async (path: string, options?: RequestInit): Promise<Response> => {
        if (options?.method)
            return writes(
                JSON.parse(options.body as string) as Record<string, unknown>,
                options.method,
            );
        if (path === '/api/categories')
            return json([
                { id: 1, name: 'First', children: [] },
                { id: 2, name: 'Second', children: [] },
            ]);
        if (path === '/api/categories/1/attributes') return json(attributeDefinitions);
        if (path === '/api/categories/2/attributes')
            return json(attributeDefinitions.filter((a) => a.code !== 'text'));
        if (path === '/api/products/0001')
            return readStatus === 200
                ? json(original)
                : json({ detail: 'Product does not exist' }, readStatus);
        if (path.startsWith('/api/dictionaries/'))
            return json({ content: [{ id: 9, dictionaryId: 1, value: 'Option' }] });
        throw new Error(path);
    });
    vi.stubGlobal('fetch', fetch);
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    const router = createMemoryRouter(
        [
            { path: '/products/new', element: <ProductEditorPage /> },
            { path: '/products/:ean/edit', element: <ProductEditorPage /> },
            { path: '/products', element: <p>Returned to list</p> },
        ],
        {
            initialEntries: [
                {
                    pathname: edit ? '/products/0001/edit' : '/products/new',
                    state: { returnUrl: '/products?page=3&sort=updatedAt' },
                },
            ],
        },
    );
    render(
        <QueryClientProvider client={client}>
            <NotificationProvider>
                <RouterProvider router={router} />
            </NotificationProvider>
        </QueryClientProvider>,
    );
    return { client, router, writes, fetch };
};
afterEach(() => vi.unstubAllGlobals());
it('shows a missing product and retries the read without rendering an empty edit form', async () => {
    const { fetch } = setup(true, undefined, 404);
    await screen.findByText('Product does not exist');
    expect(screen.queryByRole('textbox', { name: 'Product name' })).not.toBeInTheDocument();
    const previous = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (path, options) =>
        path === '/api/products/0001' ? json(original) : previous(path, options),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('textbox', { name: 'Product name' })).toHaveValue('Original');
});
it('preserves local edits when a background read fails', async () => {
    const { client, fetch } = setup(true);
    const name = await screen.findByRole('textbox', { name: 'Product name' });
    fireEvent.change(name, { target: { value: 'Keep my edits' } });
    const previous = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (path, options) =>
        path === '/api/products/0001' ? json({}, 503) : previous(path, options),
    );
    await act(async () => {
        await client.invalidateQueries({ queryKey: ['product', '0001'] });
    });
    expect(name).toHaveValue('Keep my edits');
    expect(screen.getByRole('button', { name: 'Save product' })).toBeInTheDocument();
});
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
const fillNew = async () => {
    fireEvent.change(await screen.findByRole('textbox', { name: 'Product name' }), {
        target: { value: 'Created' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'EAN' }), {
        target: { value: '0000123' },
    });
    await choose('Category', 'First');
    await screen.findByRole('textbox', { name: 'Description *' });
};
it('creates an incomplete draft, preserves EAN, returns to the list and shows success', async () => {
    const { router, writes } = setup();
    await fillNew();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('Returned to list');
    expect(writes).toHaveBeenCalledWith(
        expect.objectContaining({ ean: '0000123', status: 'DRAFT', attributes: [] }),
        'POST',
    );
    expect(router.state.location.search).toBe('?page=3&sort=updatedAt');
    expect(screen.getByText('Product created successfully.')).toBeInTheDocument();
});
it('blocks incomplete active products and accepts false, zero and multiple values', async () => {
    const { writes } = setup();
    await fillNew();
    await choose('Status', 'Active');
    expect(screen.getByRole('button', { name: 'Save product' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Description *' }), {
        target: { value: 'One' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add another value' }));
    const texts = screen.getAllByRole('textbox', { name: 'Description *' });
    fireEvent.change(texts[1], { target: { value: 'Two' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Description value 1' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '0' } });
    await choose('Refurbished', 'No');
    await choose('Brand', 'Option');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('Returned to list');
    expect(writes.mock.calls[0][0].attributes).toEqual([
        { attributeCode: 'text', textValue: 'Two' },
        { attributeCode: 'number', numberValue: 0 },
        { attributeCode: 'flag', booleanValue: false },
        { attributeCode: 'brand', dictionaryValueId: 9 },
    ]);
});
it('preserves EAN and expected version and ignores refetch changes', async () => {
    const { client, writes } = setup(true);
    const name = await screen.findByRole('textbox', { name: 'Product name' });
    expect(screen.getByRole('textbox', { name: 'EAN' })).toHaveAttribute('readonly');
    expect(await screen.findByRole('combobox', { name: 'Brand' })).toHaveValue('Saved brand');
    fireEvent.change(name, { target: { value: 'Unsaved' } });
    act(() =>
        client.setQueryData(['product', '0001'], {
            ...original,
            name: 'New server value',
            version: 8,
            categoryId: 2,
        }),
    );
    expect(name).toHaveValue('Unsaved');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('Returned to list');
    expect(writes).toHaveBeenCalledWith(
        expect.objectContaining({ version: 7, name: 'Unsaved', categoryId: 1 }),
        'PUT',
    );
});
it('cancels and confirms destructive category changes without restoring removed values', async () => {
    setup(true);
    await screen.findByRole('textbox', { name: 'Product name' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Description *' }), {
        target: { value: 'Local edit' },
    });
    await choose('Category', 'Second');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Description: Local edit/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('textbox', { name: 'Description *' })).toHaveValue('Local edit');
    await choose('Category', 'Second');
    fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
            name: 'Confirm category change',
        }),
    );
    await waitFor(() =>
        expect(screen.queryByRole('textbox', { name: 'Description *' })).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole('combobox', { name: 'Brand' })).toHaveValue('Saved brand');
    await choose('Category', 'First');
    expect(await screen.findByRole('textbox', { name: 'Description *' })).toHaveValue('');
});
it('handles duplicate EAN without losing entered values', async () => {
    setup(false, async () => json({ detail: 'Duplicate EAN' }, 409));
    await fillNew();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('A product with this EAN already exists.');
    expect(screen.getByRole('textbox', { name: 'Product name' })).toHaveValue('Created');
});
it('keeps unsaved data on a version conflict and confirms explicit reload', async () => {
    setup(true, async () => json({ detail: 'Stale product' }, 409));
    const name = await screen.findByRole('textbox', { name: 'Product name' });
    fireEvent.change(name, { target: { value: 'My edits' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText(/This product was modified by another user/);
    expect(name).toHaveValue('My edits');
    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(name).toHaveValue('My edits');
    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
            name: 'Load latest version',
        }),
    );
    await waitFor(() => expect(name).toHaveValue('Original'));
});
it('maps indexed validation errors to the supplied field and retains unknown errors', async () => {
    setup(true, async () =>
        json(
            {
                detail: 'Invalid',
                errors: {
                    'attributes[0].attributeCode': 'Invalid description',
                    unfamiliar: 'Unexpected rule',
                },
            },
            400,
        ),
    );
    await screen.findByRole('textbox', { name: 'Product name' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await screen.findByText('Invalid description');
    expect(screen.getByText(/unfamiliar: Unexpected rule/)).toBeInTheDocument();
});
it('prevents duplicate saves and disables fields during the request', async () => {
    let resolve!: (response: Response) => void;
    const { writes } = setup(
        true,
        () =>
            new Promise((done) => {
                resolve = done;
            }),
    );
    await screen.findByRole('textbox', { name: 'Product name' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled());
    const button = screen.getByRole('button', { name: 'Save product' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(writes).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeDisabled();
    await act(async () => resolve(json(original)));
    await screen.findByText('Returned to list');
});
it('warns before cancel and supports staying in the form', async () => {
    setup(true);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Product name' }), {
        target: { value: 'Changed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(await screen.findByRole('textbox', { name: 'Product name' })).toHaveValue('Changed');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard changes' }),
    );
    await screen.findByText('Returned to list');
});
it.each([false, true])(
    'creates inline dictionary values or reports duplicate conflicts (%s)',
    async (duplicate) => {
        setup(true, async () =>
            duplicate
                ? json({ detail: 'Duplicate' }, 409)
                : json({ id: 99, dictionaryId: 1, value: 'New brand' }, 201),
        );
        await screen.findByRole('button', { name: 'Create dictionary value' });
        fireEvent.click(screen.getByRole('button', { name: 'Create dictionary value' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'New value' }), {
            target: { value: 'New brand' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add value' }));
        if (duplicate) {
            await screen.findByText(/This value already exists/);
            expect(screen.getByRole('dialog')).toBeInTheDocument();
        } else {
            await screen.findByText('Dictionary value created successfully.');
            expect(await screen.findByRole('combobox', { name: 'Brand' })).toHaveValue('New brand');
        }
    },
);
