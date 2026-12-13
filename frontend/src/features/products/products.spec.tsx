import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { Completeness } from './components/Completeness';
import { useProductListParams } from './hooks/useProductListParams';
import { DebouncedSearch } from '../../shared/components/DebouncedSearch';
import { flattenCategories } from '../categories/utils/flattenCategories';

it.each([
    [0, 0, 100],
    [1, 2, 50],
    [4, 4, 100],
])('renders completeness %s/%s', (populated, required, percent) => {
    render(
        <Completeness
            populated={populated}
            required={required}
        />,
    );
    expect(screen.getByText(`${populated}/${required}`)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(percent));
});

it('debounces typing and cancels pending input on navigation/unmount', () => {
    vi.useFakeTimers();
    try {
        const commit = vi.fn();
        const view = render(
            <DebouncedSearch
                value=""
                onCommit={commit}
            />,
        );
        fireEvent.change(screen.getByLabelText('Search products'), { target: { value: 'Lamp' } });
        act(() => vi.advanceTimersByTime(299));
        expect(commit).not.toHaveBeenCalled();
        act(() => vi.advanceTimersByTime(1));
        expect(commit).toHaveBeenCalledWith('Lamp');
        fireEvent.change(screen.getByLabelText('Search products'), { target: { value: 'Other' } });
        view.unmount();
        act(() => vi.advanceTimersByTime(300));
        expect(commit).toHaveBeenCalledTimes(1);
    } finally {
        vi.useRealTimers();
    }
});

const NavigationProbe = () => {
    const { state, change } = useProductListParams();
    const location = useLocation();
    const navigate = useNavigate();
    return (
        <>
            <output>{JSON.stringify(state)}</output>
            <p data-testid="url">{location.search}</p>
            <button onClick={() => change({ status: 'ACTIVE' })}>Active</button>
            <button onClick={() => navigate(-1)}>Back</button>
            <button onClick={() => navigate(1)}>Forward</button>
        </>
    );
};

it('restores URL state with back/forward and resets the page when filtering', async () => {
    render(
        <MemoryRouter initialEntries={['/products?page=3&size=50']}>
            <NavigationProbe />
        </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('sort=name'));
    fireEvent.click(screen.getByText('Active'));
    expect(screen.getByRole('status')).toHaveTextContent('"page":0');
    expect(screen.getByRole('status')).toHaveTextContent('"status":"ACTIVE"');
    fireEvent.click(screen.getByText('Back'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('"page":2'));
    fireEvent.click(screen.getByText('Forward'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('"status":"ACTIVE"'));
});

it('replaces invalid URL parameters once with a canonical URL', async () => {
    render(
        <MemoryRouter initialEntries={['/products?page=-1&sort=ean&dictionaryValueId=3']}>
            <NavigationProbe />
        </MemoryRouter>,
    );
    await waitFor(() =>
        expect(screen.getByTestId('url').textContent).toBe(
            '?sort=name&direction=asc&page=1&size=20',
        ),
    );
});

it('flattens category paths without losing parent names', () => {
    expect(
        flattenCategories([
            { id: 1, name: 'Books', children: [{ id: 2, name: 'Fiction', children: [] }] },
        ]),
    ).toEqual([
        { id: 1, label: 'Books' },
        { id: 2, label: 'Books / Fiction' },
    ]);
});
