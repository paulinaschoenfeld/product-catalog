import { Box, Button, Chip, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ProductListItem } from '../../api/contracts'
import { fetchProducts } from './api'
import { defaults, parseParams, serializeParams } from './listParams'
import { useProductListParams } from './useProductListParams'
import { ProductFilters } from './ProductFilters'
import { Completeness } from './Completeness'
import { QueryError } from '../../shared/QueryError'

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
const columns: GridColDef<ProductListItem>[] = [
  { field: 'name', headerName: 'Product name', minWidth: 240, flex: 1.4,
    renderCell: ({ row }) => <Typography variant="body2" noWrap sx={{ fontWeight: 600 }} title={row.name}>{row.name}</Typography> },
  { field: 'ean', headerName: 'EAN', width: 155, sortable: false,
    renderCell: ({ value }) => <Box component="span" sx={{ fontFamily: 'monospace', fontSize: 13 }}>{value}</Box> },
  { field: 'categoryPath', headerName: 'Category path', minWidth: 230, flex: 1.2, sortable: false,
    valueGetter: (_, row) => row.categoryPath.map(part => part.name).join(' / '),
    renderCell: ({ value }) => <Typography variant="body2" noWrap title={value as string}>{value}</Typography> },
  { field: 'status', headerName: 'Status', width: 105, sortable: false,
    renderCell: ({ row }) => <Chip size="small" label={row.status === 'ACTIVE' ? 'Active' : 'Draft'}
      color={row.status === 'ACTIVE' ? 'success' : 'default'} variant="outlined" /> },
  { field: 'completeness', headerName: 'Completeness', width: 145, sortable: false,
    renderCell: ({ row }) => <Completeness populated={row.populatedRequiredAttributes} required={row.requiredAttributes} /> },
  { field: 'updatedAt', headerName: 'Last modified', width: 190,
    valueFormatter: value => date.format(new Date(value as string)) },
]

function NoRows() {
  return <Stack sx={{ alignItems: 'center', justifyContent: 'center', height: '100%', p: 3 }}>
    <Typography variant="subtitle1">No products found</Typography>
    <Typography variant="body2" color="text.secondary">Try a broader search or clear the filters.</Typography>
  </Stack>
}

export function ProductListPage() {
  const { state, canonical, change, setParams } = useProductListParams()
  const query = useQuery({ queryKey: ['products', canonical], queryFn: ({ signal }) => fetchProducts(state, signal),
    placeholderData: keepPreviousData })
  const total = query.data?.totalElements ?? 0
  return <Stack spacing={3}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
      <Box><Typography variant="overline" color="primary">Catalog workspace</Typography>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>Products</Typography>
        <Typography color="text.secondary" sx={{ mt: 1 }}>Browse your catalog, check completeness and find the products you need.</Typography>
      </Box>
      <Chip label={query.data ? `${total.toLocaleString('en-GB')} products` : 'Product directory'} variant="outlined" />
    </Stack>
    <ProductFilters state={state} change={change}
      clear={() => setParams(serializeParams({ ...defaults, sort: state.sort, direction: state.direction, size: state.size }))} />
    {query.error && <QueryError error={query.error} retry={() => { void query.refetch() }} />}
    {!query.isPlaceholderData && query.data && state.page >= query.data.totalPages && state.page > 0 &&
      <Paper variant="outlined" sx={{ p: 2 }}><Typography>This page has no products.</Typography>
        <Button onClick={() => change({})}>Return to first page</Button></Paper>}
    {query.isPending && <Paper variant="outlined" sx={{ p: 8 }}><Stack spacing={2} sx={{ alignItems: 'center' }}>
      <CircularProgress aria-label="Loading products" /><Typography role="status">Loading products…</Typography>
    </Stack></Paper>}
    {!query.error && query.data && (query.isPlaceholderData || state.page === 0 || state.page < query.data.totalPages) &&
    <Paper variant="outlined" sx={{ height: 650, width: '100%', overflow: 'hidden' }}>
      <DataGrid rows={query.data?.content ?? []} columns={columns} getRowId={row => row.ean}
        rowCount={total} loading={query.isFetching} paginationMode="server" sortingMode="server"
        paginationModel={{ page: state.page, pageSize: state.size }}
        pageSizeOptions={[...new Set([20, 50, 100, state.size])].sort((a, b) => a - b)}
        onPaginationModelChange={model => setParams(previous => serializeParams({
          ...parseParams(previous), page: model.pageSize !== state.size ? 0 : model.page, size: model.pageSize,
        }))}
        sortModel={[{ field: state.sort, sort: state.direction }]} sortingOrder={['asc', 'desc']}
        onSortModelChange={model => change({ sort: model[0]?.field === 'updatedAt' ? 'updatedAt' : 'name', direction: model[0]?.sort === 'desc' ? 'desc' : 'asc' })}
        disableColumnFilter disableColumnMenu disableRowSelectionOnClick
        slots={{ noRowsOverlay: NoRows }} rowHeight={64}
        sx={{ border: 0, '& .MuiDataGrid-columnHeader': { bgcolor: '#f5f7fb' },
          '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center' } }} />
    </Paper>}
    <Typography variant="caption" color="text.secondary">Category filters include subcategories. All dates are displayed in your local time zone.</Typography>
  </Stack>
}
