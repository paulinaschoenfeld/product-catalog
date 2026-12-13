import type { GridRowSelectionModel } from '@mui/x-data-grid';
import { useMemo } from 'react';
import { Paper, Stack, Typography, useMediaQuery } from '@mui/material';
import { workspaceMedia, workspaceQuery } from '../../../shared/utils/workspaceLayout';
import { DataGrid } from '@mui/x-data-grid';
import type { GridPaginationModel, GridSortModel } from '@mui/x-data-grid';
import type { Page } from '../../../types/api';
import type { ProductListItem } from '../../../types/product';
import { productColumns } from './productColumns';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { Link } from '@mui/material';
import type { GridRenderCellParams } from '@mui/x-data-grid';

interface ProductTableProps {
    data: Page<ProductListItem>;
    paginationModel: GridPaginationModel;
    sortModel: GridSortModel;
    onPaginationChange: (model: GridPaginationModel) => void;
    onSortChange: (model: GridSortModel) => void;
    loading: boolean;
    stale: boolean;
    selectionModel?: GridRowSelectionModel;
    onSelectionChange?: (model: GridRowSelectionModel) => void;
    selectionDisabled?: boolean;
    filteredSelection?: boolean;
}

const getRowId = (row: ProductListItem) => row.ean;

const sortingOrder: ('asc' | 'desc')[] = ['asc', 'desc'];

const NoRows = () => (
    <Stack sx={{ alignItems: 'center', justifyContent: 'center', height: '100%', p: 3 }}>
        <Typography variant="subtitle1">No products found</Typography>
        <Typography
            variant="body2"
            color="text.secondary"
        >
            Try a broader search or clear the filters.
        </Typography>
    </Stack>
);

const slots = { noRowsOverlay: NoRows };

export const ProductTable = ({
    data,
    paginationModel,
    sortModel,
    onPaginationChange,
    onSortChange,
    loading,
    stale,
    selectionModel,
    onSelectionChange,
    selectionDisabled,
    filteredSelection,
}: ProductTableProps) => {
    const location = useLocation();
    const returnUrl = location.pathname + location.search;
    const columns = useMemo(
        () =>
            productColumns.map((column) =>
                column.field === 'name'
                    ? {
                          ...column,
                          renderCell: ({ row, tabIndex }: GridRenderCellParams<ProductListItem>) =>
                              stale ? (
                                  <Typography variant="body2">{row.name}</Typography>
                              ) : (
                                  <Link
                                      component={RouterLink}
                                      to={'/products/' + encodeURIComponent(row.ean) + '/edit'}
                                      state={{ returnUrl }}
                                      tabIndex={tabIndex}
                                  >
                                      {row.name}
                                  </Link>
                              ),
                      }
                    : column,
            ),
        [stale, returnUrl],
    );
    const viewportWorkspace = useMediaQuery(workspaceQuery);
    const pageSizes = useMemo(
        () => [...new Set([20, 50, 100, paginationModel.pageSize])].sort((a, b) => a - b),
        [paginationModel.pageSize],
    );
    return (
        <Stack
            spacing={1}
            data-product-table
            sx={{ minWidth: 0, [workspaceMedia]: { flex: '1 1 0%', minHeight: 0 } }}
            aria-busy={loading}
        >
            {stale && (
                <Typography
                    role="status"
                    variant="body2"
                    color="text.secondary"
                >
                    Updating results. Previous rows are shown for reference.
                </Typography>
            )}
            <Paper
                variant="outlined"
                sx={{
                    width: '100%',
                    minWidth: 0,
                    overflow: 'hidden',
                    [workspaceMedia]: {
                        flex: 1,
                        minHeight: 0,
                        display: 'flex',
                        flexDirection: 'column',
                    },
                }}
            >
                <DataGrid
                    autoHeight={!viewportWorkspace}
                    aria-label="Products"
                    rows={data.content}
                    columns={columns}
                    getRowId={getRowId}
                    rowCount={data.totalElements}
                    loading={loading}
                    paginationMode="server"
                    sortingMode="server"
                    paginationModel={paginationModel}
                    pageSizeOptions={pageSizes}
                    onPaginationModelChange={onPaginationChange}
                    sortModel={sortModel}
                    sortingOrder={sortingOrder}
                    onSortModelChange={onSortChange}
                    disableColumnFilter
                    disableColumnMenu
                    disableRowSelectionOnClick
                    checkboxSelection
                    disableRowSelectionExcludeModel
                    keepNonExistentRowsSelected
                    rowSelectionModel={selectionModel}
                    onRowSelectionModelChange={onSelectionChange}
                    isRowSelectable={() => !selectionDisabled}
                    slotProps={{
                        baseCheckbox: { disabled: selectionDisabled || filteredSelection },
                        rowCheckbox: { disabled: selectionDisabled || filteredSelection },
                    }}
                    slots={slots}
                    rowHeight={64}
                    sx={{ '--DataGrid-overlayHeight': '144px' }}
                />
            </Paper>
        </Stack>
    );
};
