import { Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchProducts } from './api';
import { useProductListParams } from './hooks/useProductListParams';
import { ProductFilters } from './components/ProductFilters';
import { ProductTable } from './components/ProductTable';
import { QueryError } from '../../shared/components/QueryError';
import { workspaceMedia } from '../../shared/utils/workspaceLayout';
import { Link as RouterLink, useLocation } from 'react-router-dom';

export const ProductListPage = () => {
    const location = useLocation();
    const list = useProductListParams();
    const { state, canonical } = list;
    const query = useQuery({
        queryKey: ['products', canonical],
        queryFn: ({ signal }) => fetchProducts(state, signal),
        placeholderData: keepPreviousData,
    });
    const outsidePage =
        !query.isPlaceholderData &&
        query.data &&
        state.page > 0 &&
        state.page >= query.data.totalPages;
    const countLabel = query.isFetching
        ? 'Updating results…'
        : query.data
          ? query.data.totalElements === 0
              ? 'No products found'
              : `${query.data.totalElements.toLocaleString('en-GB')} ${query.data.totalElements === 1 ? 'product' : 'products'} found`
          : 'Product directory';
    return (
        <Stack
            spacing={3}
            sx={{
                minWidth: 0,
                [workspaceMedia]: {
                    flex: 1,
                    minHeight: 0,
                    '& > :not([data-product-table])': { flexShrink: 0 },
                },
            }}
        >
            <Stack
                direction="row"
                sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 1,
                }}
            >
                <Box>
                    <Typography
                        variant="overline"
                        color="primary"
                    >
                        Catalog workspace
                    </Typography>
                    <Typography
                        variant="h4"
                        component="h1"
                        sx={{ fontWeight: 700 }}
                    >
                        Products
                    </Typography>
                    <Typography
                        color="text.secondary"
                        sx={{ mt: 1 }}
                    >
                        Browse your catalog, check completeness and find the products you need.
                    </Typography>
                </Box>
                <Button
                    component={RouterLink}
                    to="/products/new"
                    state={{ returnUrl: location.pathname + location.search }}
                    variant="contained"
                >
                    Add product
                </Button>
            </Stack>
            <ProductFilters
                state={state}
                change={list.change}
                clear={list.clear}
                commitSearch={list.commitSearch}
                navigationKey={list.navigationKey}
            />
            {query.error && (
                <QueryError
                    error={query.error}
                    retry={() => {
                        void query.refetch();
                    }}
                />
            )}
            {outsidePage && (
                <Paper
                    variant="outlined"
                    sx={{ p: 2 }}
                >
                    <Typography>This page has no products.</Typography>
                    <Button
                        onClick={() => list.changePagination({ page: 0, pageSize: state.size })}
                    >
                        Return to first page
                    </Button>
                </Paper>
            )}
            {query.isPending && (
                <Paper
                    variant="outlined"
                    sx={{ p: 8 }}
                >
                    <Stack
                        spacing={2}
                        sx={{ alignItems: 'center' }}
                    >
                        <CircularProgress aria-label="Loading products" />
                        <Typography role="status">Loading products…</Typography>
                    </Stack>
                </Paper>
            )}
            <Box
                role="toolbar"
                aria-label="Product results"
            >
                <Typography role="status">{countLabel}</Typography>
            </Box>
            {!query.error && query.data && !outsidePage && (
                <ProductTable
                    data={query.data}
                    paginationModel={list.paginationModel}
                    sortModel={list.sortModel}
                    onPaginationChange={list.changePagination}
                    onSortChange={list.changeSort}
                    loading={query.isFetching}
                    stale={query.isPlaceholderData}
                />
            )}
            <Typography
                variant="caption"
                color="text.secondary"
            >
                Category filters include subcategories. All dates are displayed in your local time
                zone.
            </Typography>
        </Stack>
    );
};
