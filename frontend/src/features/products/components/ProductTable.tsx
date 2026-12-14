import {
    Box,
    Checkbox,
    Chip,
    Link,
    LinearProgress,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TableSortLabel,
    TablePagination,
    Tooltip,
    Typography,
} from '@mui/material';
import type { TablePaginationModel, TableSortModel } from '../types/table';
import type { RowSelectionModel } from '../../bulk/types/bulk';
import type { Page } from '../../../types/api';
import type { ProductListItem } from '../../../types/product';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { capitalizeFirst, formatDate } from '../../../shared/utils/presentation';
import { stickyMedia } from '../../../shared/hooks/useStickyHeight';
import { Completeness } from './Completeness';
interface ProductTableProps {
    data: Page<ProductListItem>;
    paginationModel: TablePaginationModel;
    sortModel: TableSortModel;
    onPaginationChange: (model: TablePaginationModel) => void;
    onSortChange: (model: TableSortModel) => void;
    loading: boolean;
    stale: boolean;
    selectionModel?: RowSelectionModel;
    onSelectionChange?: (model: RowSelectionModel) => void;
    selectionDisabled?: boolean;
    filteredSelection?: boolean;
}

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
    const selected = selectionModel?.ids ?? new Set<string>();
    const all = data.content.length > 0 && data.content.every((p) => selected.has(p.ean));
    const some = data.content.some((p) => selected.has(p.ean));
    const toggle = (eans: string[], checked: boolean) => {
        if (selectionDisabled || filteredSelection) return;
        const ids = new Set(selected);
        eans.forEach((ean) => (checked ? ids.add(ean) : ids.delete(ean)));
        onSelectionChange?.({ type: 'include', ids });
    };
    const columns = [
        ['name', 'Product name'],
        ['ean', 'EAN'],
        ['categoryPath', 'Category path'],
        ['status', 'Status'],
        ['completeness', 'Completeness'],
        ['updatedAt', 'Last modified'],
    ];
    return (
        <Box
            data-product-table
            aria-busy={loading}
            sx={{ minWidth: 0 }}
        >
            {stale && (
                <Typography role="status">
                    Updating results. Previous rows are shown for reference.
                </Typography>
            )}
            {loading && <LinearProgress aria-label="Loading products" />}
            <Paper
                variant="outlined"
                sx={{ overflowX: 'auto', [stickyMedia]: { overflow: 'visible' } }}
            >
                <Table
                    aria-label="Products"
                    size="small"
                    sx={{
                        minWidth: 1100,
                        tableLayout: 'fixed',
                        borderCollapse: 'separate',
                        '& th': {
                            [stickyMedia]: {
                                position: 'sticky',
                                top: 'calc(var(--appbar-height, 64px) + var(--controls-height, 0px))',
                                zIndex: 4,
                            },
                        },
                        '& td': { height: 52 },
                    }}
                >
                    <colgroup>
                        {[52, 240, 150, 240, 105, 145, 190].map((width, i) => (
                            <col
                                key={i}
                                style={{ width }}
                            />
                        ))}
                    </colgroup>
                    <TableHead>
                        <TableRow>
                            <TableCell padding="checkbox">
                                <Checkbox
                                    checked={all}
                                    indeterminate={some && !all}
                                    disabled={
                                        selectionDisabled ||
                                        filteredSelection ||
                                        !data.content.length
                                    }
                                    onChange={(_, checked) =>
                                        toggle(
                                            data.content.map((p) => p.ean),
                                            checked,
                                        )
                                    }
                                    slotProps={{ input: { 'aria-label': 'Select all rows' } }}
                                />
                            </TableCell>
                            {columns.map(([field, label]) => (
                                <TableCell
                                    key={field}
                                    aria-sort={
                                        field === 'name' || field === 'updatedAt'
                                            ? sortModel[0]?.field === field
                                                ? sortModel[0].sort === 'asc'
                                                    ? 'ascending'
                                                    : 'descending'
                                                : 'none'
                                            : undefined
                                    }
                                    onClick={
                                        field === 'name' || field === 'updatedAt'
                                            ? () =>
                                                  onSortChange([
                                                      {
                                                          field,
                                                          sort:
                                                              sortModel[0]?.field === field &&
                                                              sortModel[0].sort === 'asc'
                                                                  ? 'desc'
                                                                  : 'asc',
                                                      },
                                                  ])
                                            : undefined
                                    }
                                >
                                    {field === 'name' || field === 'updatedAt' ? (
                                        <TableSortLabel
                                            active={sortModel[0]?.field === field}
                                            direction={
                                                sortModel[0]?.field === field
                                                    ? (sortModel[0].sort ?? 'asc')
                                                    : 'asc'
                                            }
                                        >
                                            {label}
                                        </TableSortLabel>
                                    ) : (
                                        label
                                    )}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {data.content.map((row) => {
                            const path = row.categoryPath
                                .map((c) => capitalizeFirst(c.name))
                                .join(' / ');
                            return (
                                <TableRow
                                    key={row.ean}
                                    selected={selected.has(row.ean)}
                                    hover
                                >
                                    <TableCell padding="checkbox">
                                        <Checkbox
                                            checked={selected.has(row.ean)}
                                            disabled={selectionDisabled || filteredSelection}
                                            onChange={(_, checked) => toggle([row.ean], checked)}
                                            slotProps={{ input: { 'aria-label': 'Select row' } }}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        {stale ? (
                                            row.name
                                        ) : (
                                            <Link
                                                component={RouterLink}
                                                to={
                                                    '/products/' +
                                                    encodeURIComponent(row.ean) +
                                                    '/edit'
                                                }
                                                state={{
                                                    returnUrl: location.pathname + location.search,
                                                }}
                                            >
                                                {row.name}
                                            </Link>
                                        )}
                                    </TableCell>
                                    <TableCell sx={{ fontFamily: 'monospace' }}>
                                        {row.ean}
                                    </TableCell>
                                    <TableCell>
                                        <Tooltip title={path}>
                                            <Typography
                                                tabIndex={0}
                                                variant="body2"
                                                noWrap
                                            >
                                                {path}
                                            </Typography>
                                        </Tooltip>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="small"
                                            variant="outlined"
                                            color={row.status === 'ACTIVE' ? 'success' : 'default'}
                                            label={row.status === 'ACTIVE' ? 'Active' : 'Draft'}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <Completeness
                                            populated={row.populatedRequiredAttributes}
                                            required={row.requiredAttributes}
                                        />
                                    </TableCell>
                                    <TableCell>{formatDate(row.updatedAt)}</TableCell>
                                </TableRow>
                            );
                        })}
                        {!data.content.length && (
                            <TableRow>
                                <TableCell colSpan={7}>
                                    <Typography>No products found</Typography>
                                    <Typography>
                                        Try a broader search or clear the filters.
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </Paper>
            <TablePagination
                slotProps={{
                    toolbar: {
                        sx: {
                            flexWrap: { xs: 'wrap', sm: 'nowrap' },
                            justifyContent: 'flex-end',
                            columnGap: 1,
                            py: { xs: 1, sm: 0 },
                        },
                    },
                    spacer: { sx: { display: { xs: 'none', sm: 'block' } } },
                    selectLabel: { sx: { m: 0 } },
                    displayedRows: { sx: { m: 0 } },
                }}
                sx={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 6,
                    bgcolor: 'background.paper',
                    borderTop: 1,
                    borderColor: 'divider',
                    boxShadow: 2,
                }}
                component="div"
                count={data.totalElements}
                page={paginationModel.page}
                rowsPerPage={paginationModel.pageSize}
                rowsPerPageOptions={[...new Set([20, 50, 100, paginationModel.pageSize])].sort(
                    (a, b) => a - b,
                )}
                onPageChange={(_, page) => onPaginationChange({ ...paginationModel, page })}
                onRowsPerPageChange={(e) =>
                    onPaginationChange({ page: 0, pageSize: Number(e.target.value) })
                }
                showFirstButton
                showLastButton
            />
        </Box>
    );
};
