import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProductFilters } from './components/ProductFilters';
import { DictionaryValueFilter } from '../dictionaries/components/DictionaryValueFilter';
import { fetchCategories } from '../categories/api';
import {
    fetchDictionaryAttributes,
    fetchDictionaryValue,
    fetchDictionaryValues,
} from '../dictionaries/api';
import { defaults } from './utils/listParams';
import { ApiError } from '../../api/client';
import type { CategoryNode } from '../../types/category';

vi.mock('../categories/api', () => ({ fetchCategories: vi.fn() }));
vi.mock('../dictionaries/api', () => ({
    fetchDictionaryAttributes: vi.fn(),
    fetchDictionaryValue: vi.fn(),
    fetchDictionaryValues: vi.fn(),
}));

beforeEach(() => {
    vi.mocked(fetchCategories).mockResolvedValue([{ id: 1, name: 'Books', children: [] }]);
    vi.mocked(fetchDictionaryAttributes).mockResolvedValue([
        { code: 'brand', name: 'Brand', type: 'DICTIONARY', dictionaryId: 1, multiValued: false },
    ]);
    vi.mocked(fetchDictionaryValues).mockResolvedValue({
        content: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
    });
    vi.mocked(fetchDictionaryValue).mockImplementation(async (id, valueId) => {
        if (valueId === 100) return { id: valueId, dictionaryId: id, value: 'Selected brand' };
        throw new ApiError(404, { detail: 'Dictionary value does not exist in this dictionary' });
    });
});
afterEach(() => vi.resetAllMocks());

const TestProviders = ({ children }: { children: ReactNode }) => {
    const [client] = useState(
        () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    );
    return (
        <QueryClientProvider client={client}>
            <MemoryRouter>{children}</MemoryRouter>
        </QueryClientProvider>
    );
};

it('keeps nonexistent category and attribute filters visible and explicitly removable', async () => {
    const change = vi.fn();
    render(
        <ProductFilters
            state={{ ...defaults, categoryId: 999, attributeCode: 'lost', dictionaryValueId: 9 }}
            change={change}
            clear={vi.fn()}
            commitSearch={vi.fn()}
            navigationKey="initial"
        />,
        { wrapper: TestProviders },
    );
    expect(await screen.findByDisplayValue('Unknown category (#999)')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Unknown attribute (lost)')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Value #9')).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Remove category filter'));
    expect(change).toHaveBeenLastCalledWith({ categoryId: undefined });
    fireEvent.click(screen.getByText('Remove attribute filter'));
    expect(change).toHaveBeenLastCalledWith({
        attributeCode: undefined,
        dictionaryValueId: undefined,
    });
});

it('does not delete a valid category while reference data is still loading', async () => {
    let finish!: (data: CategoryNode[]) => void;
    vi.mocked(fetchCategories).mockImplementation(
        () =>
            new Promise((resolve) => {
                finish = resolve;
            }),
    );
    const change = vi.fn();
    render(
        <ProductFilters
            state={{ ...defaults, categoryId: 1 }}
            change={change}
            clear={vi.fn()}
            commitSearch={vi.fn()}
            navigationKey="initial"
        />,
        { wrapper: TestProviders },
    );
    expect(screen.getByDisplayValue('Category #1')).toBeInTheDocument();
    expect(screen.queryByText('Remove category filter')).not.toBeInTheDocument();
    finish([{ id: 1, name: 'Books', children: [] }]);
    expect(await screen.findByDisplayValue('Books')).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
});

it('preserves filters on a temporary reference-data error and allows retry', async () => {
    vi.mocked(fetchCategories).mockRejectedValueOnce(new Error('Network failed'));
    const change = vi.fn();
    render(
        <ProductFilters
            state={{ ...defaults, categoryId: 1 }}
            change={change}
            clear={vi.fn()}
            commitSearch={vi.fn()}
            navigationKey="initial"
        />,
        { wrapper: TestProviders },
    );
    expect(
        await screen.findByText('Unable to connect. Check that the backend is running.'),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('Category #1')).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByDisplayValue('Books')).toBeInTheDocument();
});

it('shows a missing or wrong-dictionary value instead of an empty selection', async () => {
    const change = vi.fn();
    render(
        <DictionaryValueFilter
            dictionaryId={1}
            valueId={999}
            onChange={change}
        />,
        { wrapper: TestProviders },
    );
    expect(await screen.findByDisplayValue('Unknown value (#999)')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Remove value filter'));
    expect(change).toHaveBeenCalledWith(undefined);
});

it('synchronizes dictionary text on selected-value navigation and clears stale typed search', async () => {
    const change = vi.fn();
    const view = render(
        <DictionaryValueFilter
            dictionaryId={1}
            valueId={100}
            onChange={change}
        />,
        { wrapper: TestProviders },
    );
    const input = await screen.findByDisplayValue('Selected brand');
    input.focus();
    fireEvent.change(input, { target: { value: 'Pending search' } });
    view.rerender(
        <DictionaryValueFilter
            dictionaryId={1}
            valueId={undefined}
            onChange={change}
        />,
    );
    expect(screen.getByRole('combobox', { name: 'Dictionary value' })).toHaveValue('');
    await waitFor(() => expect(vi.mocked(fetchDictionaryValues)).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(
        vi.mocked(fetchDictionaryValues).mock.calls.every((call) => call[1] !== 'Pending search'),
    ).toBe(true);
});

it('restores the label when reselecting the already selected dictionary option', async () => {
    render(
        <DictionaryValueFilter
            dictionaryId={1}
            valueId={100}
            onChange={vi.fn()}
        />,
        { wrapper: TestProviders },
    );
    const input = await screen.findByDisplayValue('Selected brand');
    fireEvent.change(input, { target: { value: 'Other search' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Selected brand' }));
    expect(input).toHaveValue('Selected brand');
});
