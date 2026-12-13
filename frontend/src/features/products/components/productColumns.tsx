import { Box, Chip, Typography } from '@mui/material';
import type { GridColDef } from '@mui/x-data-grid';
import type { ProductListItem } from '../../../types/product';
import { Completeness } from './Completeness';

import { capitalizeFirst, formatDate } from '../../../shared/utils/presentation';

export const productColumns: GridColDef<ProductListItem>[] = [
    {
        field: 'name',
        headerName: 'Product name',
        minWidth: 240,
        flex: 1.4,
        renderCell: ({ row }) => (
            <Typography
                variant="body2"
                noWrap
                sx={{ fontWeight: 600 }}
                title={row.name}
            >
                {row.name}
            </Typography>
        ),
    },
    {
        field: 'ean',
        headerName: 'EAN',
        width: 155,
        sortable: false,
        renderCell: ({ value }) => (
            <Box
                component="span"
                sx={{ fontFamily: 'monospace', fontSize: 13 }}
            >
                {value}
            </Box>
        ),
    },
    {
        field: 'categoryPath',
        headerName: 'Category path',
        minWidth: 230,
        flex: 1.2,
        sortable: false,
        valueGetter: (_, row) =>
            row.categoryPath.map((part) => capitalizeFirst(part.name)).join(' / '),
        renderCell: ({ value }) => (
            <Typography
                variant="body2"
                noWrap
                title={value as string}
            >
                {value}
            </Typography>
        ),
    },
    {
        field: 'status',
        headerName: 'Status',
        width: 105,
        sortable: false,
        renderCell: ({ row }) => (
            <Chip
                size="small"
                label={row.status === 'ACTIVE' ? 'Active' : 'Draft'}
                color={row.status === 'ACTIVE' ? 'success' : 'default'}
                variant="outlined"
            />
        ),
    },
    {
        field: 'completeness',
        headerName: 'Completeness',
        width: 145,
        sortable: false,
        renderCell: ({ row }) => (
            <Completeness
                populated={row.populatedRequiredAttributes}
                required={row.requiredAttributes}
            />
        ),
    },
    {
        field: 'updatedAt',
        headerName: 'Last modified',
        width: 190,
        valueFormatter: (value) => formatDate(value as string),
    },
];
