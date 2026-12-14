import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ProductListPage } from './ProductListPage';
import { useProductListParams } from './hooks/useProductListParams';
import { DebouncedSearch } from '../../shared/components/DebouncedSearch';
import { fetchProducts } from './api';
import type { ListParams } from './types/list';
import type { Page } from '../../types/api';
import type { ProductListItem } from '../../types/product';

vi.mock('./api', () => ({ fetchProducts: vi.fn() }));

const page = (params: ListParams): Page<ProductListItem> => ({
    content: Array.from({ length: params.size }, (_, index) => ({
        ean: String(params.page * params.size + index + 1).padStart(13, '0'),
        name: `Product ${params.page * params.size + index + 1}`,
        categoryId: 1,
        categoryPath: [{ id: 1, name: 'Books' }],
        status: 'DRAFT',
        updatedAt: '2026-01-01T00:00:00Z',
        requiredAttributes: 0,
        populatedRequiredAttributes: 0,
    })),
    page: params.page,
    size: params.size,
    totalElements: 120,
    totalPages: Math.ceil(120 / params.size),
});

const LocationProbe = () => <output data-testid="location">{useLocation().search}</output>;

const renderList = (entry = '/products?page=1') => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['categories'], [{ id: 1, name: 'Books', children: [] }]);
    client.setQueryData(['attributes', 'DICTIONARY'], []);
    vi.mocked(fetchProducts).mockImplementation(async (params) => page(params));
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[entry]}>
                <LocationProbe />
                <ProductListPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
};

it('uses a singular product count and keeps Add product as the header action', async () => {
    renderList();
    vi.mocked(fetchProducts).mockResolvedValue({
        ...page({ search: '', sort: 'name', direction: 'asc', page: 0, size: 20 }),
        totalElements: 1,
        totalPages: 1,
    });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Active' }));
    expect(await screen.findByText('1 product found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add product' })).toHaveAttribute(
        'href',
        '/products/new',
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.mocked(fetchProducts).mockReset();
});

it('provides first and last page actions and disables boundary navigation', async () => {
    renderList();
    await screen.findByText('Product 1');
    expect(screen.getByRole('button', { name: 'Go to first page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Go to last page' }));
    await screen.findByText('Product 101');
    expect(screen.getByRole('button', { name: 'Go to last page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Go to first page' }));
    await screen.findByText('Product 1');
});

it('collapses filters without losing pending search, URL or selection and persists preference', async () => {
    renderList();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    const search = screen.getByRole('textbox', { name: 'Search products' });
    fireEvent.change(search, { target: { value: 'Book' } });
    const filters = screen.getByRole('button', { name: /Filters$/ });
    fireEvent.click(filters);
    expect(filters).toHaveAttribute('aria-expanded', 'false');
    expect(localStorage.getItem('catalog.filtersExpanded')).toBe('false');
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('search=Book'));
    fireEvent.click(filters);
    expect(search).toHaveValue('Book');
    expect(screen.getByText('1 active filter')).toBeInTheDocument();
});

it('restores collapsed preference and counts dictionary pairs as one filter', async () => {
    localStorage.setItem('catalog.filtersExpanded', 'false');
    renderList('/products?search=Book&status=DRAFT&attributeCode=colour&dictionaryValueId=1');
    await screen.findByText('Product 1');
    expect(screen.getByRole('button', { name: /Filters$/ })).toHaveAttribute(
        'aria-expanded',
        'false',
    );
    expect(screen.getByText('3 active filters')).toBeInTheDocument();
});

it('keeps pages 2 and 3 after table pagination events and refetches', async () => {
    renderList();
    await screen.findByText('Product 1');
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
    await screen.findByText('Product 21');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('page=2'));
    expect(vi.mocked(fetchProducts).mock.calls.at(-1)?.[0].page).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
    await screen.findByText('Product 41');
    expect(screen.getByTestId('location')).toHaveTextContent('page=3');
    fireEvent.click(screen.getByRole('button', { name: 'Go to previous page' }));
    await screen.findByText('Product 21');
    expect(screen.getByTestId('location')).toHaveTextContent('page=2');
});

it('exposes the active sort direction on sortable table headers', async () => {
    renderList();
    await screen.findByText('Product 1');
    const name = screen.getByRole('columnheader', { name: 'Product name' });
    const modified = screen.getByRole('columnheader', { name: 'Last modified' });
    expect(name).toHaveAttribute('aria-sort', 'ascending');
    expect(modified).toHaveAttribute('aria-sort', 'none');
    expect(screen.getByRole('columnheader', { name: 'EAN' })).not.toHaveAttribute('aria-sort');
    fireEvent.click(name);
    await waitFor(() => expect(name).toHaveAttribute('aria-sort', 'descending'));
    fireEvent.click(modified);
    await waitFor(() => expect(modified).toHaveAttribute('aria-sort', 'ascending'));
    expect(name).toHaveAttribute('aria-sort', 'none');
});

it('ignores identical sorting callbacks instead of resetting a selected page', async () => {
    const Probe = () => {
        const list = useProductListParams();
        return (
            <>
                <LocationProbe />
                <button onClick={() => list.changeSort([{ field: 'name', sort: 'asc' }])}>
                    Same sort
                </button>
                <button onClick={() => list.changeSort([{ field: 'name', sort: 'desc' }])}>
                    Different sort
                </button>
            </>
        );
    };
    render(
        <MemoryRouter initialEntries={['/products?page=3']}>
            <Probe />
        </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Same sort'));
    expect(screen.getByTestId('location')).toHaveTextContent('page=3');
    fireEvent.click(screen.getByText('Different sort'));
    expect(screen.getByTestId('location')).toHaveTextContent('page=1');
    expect(screen.getByTestId('location')).toHaveTextContent('direction=desc');
});

it('marks previous rows as stale during a delayed filter response', async () => {
    renderList();
    await screen.findByText('Product 1');
    let finish!: (data: Page<ProductListItem>) => void;
    vi.mocked(fetchProducts).mockImplementation(
        () =>
            new Promise((resolve) => {
                finish = resolve;
            }),
    );
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Active' }));
    expect(
        await screen.findByText('Updating results. Previous rows are shown for reference.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Product 1' })).not.toBeInTheDocument();
    await act(async () =>
        finish(page({ search: '', sort: 'name', direction: 'asc', page: 0, size: 20 })),
    );
    await waitFor(() =>
        expect(
            screen.queryByText('Updating results. Previous rows are shown for reference.'),
        ).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole('link', { name: 'Product 1' })).toHaveAttribute(
        'href',
        '/products/0000000000001/edit',
    );
});

const SearchHarness = () => {
    const list = useProductListParams();
    const navigate = useNavigate();
    return (
        <>
            <LocationProbe />
            <DebouncedSearch
                value={list.state.search}
                onCommit={list.commitSearch}
                navigationKey={list.navigationKey}
            />
            <button onClick={list.clear}>Clear</button>
            <button onClick={() => list.change({ status: 'ACTIVE' })}>Change status</button>
            <button onClick={() => navigate(-1)}>Back</button>
            <button onClick={() => navigate(1)}>Forward</button>
        </>
    );
};

it('retains the input node and focus across multiple debounce commits', () => {
    vi.useFakeTimers();
    render(
        <MemoryRouter>
            <SearchHarness />
        </MemoryRouter>,
    );
    const input = screen.getByRole('textbox', { name: 'Search products' });
    input.focus();
    fireEvent.change(input, { target: { value: 'Lamp' } });
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByTestId('location')).toHaveTextContent('search=Lamp');
    expect(screen.getByRole('textbox', { name: 'Search products' })).toBe(input);
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'Lamp shade' } });
    act(() => vi.advanceTimersByTime(300));
    expect(input).toHaveFocus();
    expect(screen.getByTestId('location')).toHaveTextContent('search=Lamp+shade');
});

it('cancels a pending draft on Clear even when the committed search was already empty', () => {
    vi.useFakeTimers();
    render(
        <MemoryRouter>
            <SearchHarness />
        </MemoryRouter>,
    );
    const input = screen.getByRole('textbox', { name: 'Search products' });
    fireEvent.change(input, { target: { value: 'Pending' } });
    act(() => vi.advanceTimersByTime(150));
    fireEvent.click(screen.getByText('Clear'));
    expect(input).toHaveValue('');
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByTestId('location')).not.toHaveTextContent('search=');
});

it('cancels old drafts on other filters and restores Back/Forward without a stale commit', () => {
    vi.useFakeTimers();
    render(
        <MemoryRouter initialEntries={['/products?search=Original&page=2']}>
            <SearchHarness />
        </MemoryRouter>,
    );
    const input = screen.getByRole('textbox', { name: 'Search products' });
    fireEvent.change(input, { target: { value: 'Pending' } });
    fireEvent.click(screen.getByText('Change status'));
    expect(input).toHaveValue('Original');
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByTestId('location')).not.toHaveTextContent('Pending');
    fireEvent.change(input, { target: { value: 'New' } });
    act(() => vi.advanceTimersByTime(300));
    fireEvent.change(input, { target: { value: 'Stale' } });
    fireEvent.click(screen.getByText('Back'));
    expect(input).toHaveValue('Original');
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByTestId('location')).not.toHaveTextContent('Stale');
    fireEvent.click(screen.getByText('Forward'));
    expect(input).toHaveValue('New');
});
