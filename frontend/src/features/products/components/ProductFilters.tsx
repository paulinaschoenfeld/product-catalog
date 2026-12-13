import { actualFilter } from '../../bulk/utils/bulk';
import { capitalizeFirst } from '../../../shared/utils/presentation';
import { useEffect, useMemo, useState } from 'react';
import {
    Collapse,
    Alert,
    Autocomplete,
    Box,
    Button,
    MenuItem,
    Paper,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { fetchCategories } from '../../categories/api';
import { flattenCategories } from '../../categories/utils/flattenCategories';
import { fetchDictionaryAttributes } from '../../dictionaries/api';
import { DictionaryValueFilter } from '../../dictionaries/components/DictionaryValueFilter';
import { DebouncedSearch } from '../../../shared/components/DebouncedSearch';
import { QueryError } from '../../../shared/components/QueryError';
import type { ListParams } from '../types/list';
import type { ProductStatus } from '../../../types/product';

interface ProductFiltersProps {
    state: ListParams;
    change: (patch: Partial<ListParams>) => void;
    clear: () => void;
    commitSearch: (value: string) => void;
    navigationKey: string;
    onValidityChange?: (valid: boolean) => void;
}

export const ProductFilters = ({
    state,
    change,
    clear,
    commitSearch,
    navigationKey,
    onValidityChange,
}: ProductFiltersProps) => {
    const [expanded, setExpanded] = useState(() => {
        try {
            return localStorage.getItem('catalog.filtersExpanded') !== 'false';
        } catch {
            return true;
        }
    });
    const activeCount = Object.keys(actualFilter(state)).filter(
        (key) => key !== 'dictionaryValueId',
    ).length;
    const categories = useQuery({
        queryKey: ['categories'],
        queryFn: ({ signal }) => fetchCategories(signal),
        staleTime: 300000,
    });
    const attributes = useQuery({
        queryKey: ['attributes', 'DICTIONARY'],
        queryFn: ({ signal }) => fetchDictionaryAttributes(signal),
        staleTime: 300000,
    });

    const options = useMemo(() => flattenCategories(categories.data ?? []), [categories.data]);
    const category = options.find((option) => option.id === state.categoryId);
    const definition = attributes.data?.find((attribute) => attribute.code === state.attributeCode);
    const invalidCategory = categories.isSuccess && state.categoryId !== undefined && !category;
    const invalidAttribute =
        attributes.isSuccess && state.attributeCode !== undefined && !definition;

    const valid =
        !invalidCategory &&
        !invalidAttribute &&
        !(state.categoryId !== undefined && !categories.isSuccess) &&
        !(state.attributeCode !== undefined && !attributes.isSuccess);
    useEffect(() => {
        onValidityChange?.(valid);
    }, [valid, onValidityChange]);
    const categoryValue =
        category ??
        (state.categoryId === undefined
            ? null
            : {
                  id: state.categoryId,
                  label: invalidCategory
                      ? `Unknown category (#${state.categoryId})`
                      : `Category #${state.categoryId}`,
              });
    const attributeValue =
        definition ??
        (state.attributeCode === undefined
            ? null
            : {
                  code: state.attributeCode,
                  name: invalidAttribute
                      ? `Unknown attribute (${state.attributeCode})`
                      : state.attributeCode,
                  type: 'DICTIONARY' as const,
                  multiValued: false,
                  dictionaryId: null,
              });

    return (
        <Paper
            variant="outlined"
            sx={{ p: 1.5 }}
        >
            <Stack
                direction="row"
                sx={{
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1,
                    mb: expanded ? 1.5 : 0,
                }}
            >
                <Button
                    aria-expanded={expanded}
                    aria-controls="catalog-filter-fields"
                    onClick={() =>
                        setExpanded((current) => {
                            const next = !current;
                            try {
                                localStorage.setItem('catalog.filtersExpanded', String(next));
                            } catch {
                                /* Storage may be unavailable. */
                            }
                            return next;
                        })
                    }
                >
                    {expanded ? '\u25be' : '\u25b8'} Filters
                </Button>
                <Typography
                    variant="body2"
                    sx={{ mr: 'auto' }}
                >
                    {activeCount === 0
                        ? 'No active filters'
                        : activeCount + (activeCount === 1 ? ' active filter' : ' active filters')}
                </Typography>
                <Button
                    size="small"
                    onClick={clear}
                >
                    Clear filters
                </Button>
            </Stack>
            <Collapse
                in={expanded}
                id="catalog-filter-fields"
            >
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: {
                            xs: '1fr',
                            sm: '1fr 1fr',
                            lg: '1.4fr 1.6fr 0.7fr 1.2fr 1.2fr',
                        },
                        gap: 1.5,
                    }}
                >
                    <DebouncedSearch
                        value={state.search}
                        onCommit={commitSearch}
                        navigationKey={navigationKey}
                    />
                    <Autocomplete
                        options={options}
                        value={categoryValue}
                        getOptionLabel={(option) => option.label}
                        isOptionEqualToValue={(a, b) => a.id === b.id}
                        onChange={(_, option) => change({ categoryId: option?.id })}
                        loading={categories.isFetching}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                label="Category"
                                placeholder="All categories"
                                size="small"
                                error={invalidCategory}
                                helperText="Includes all subcategories"
                            />
                        )}
                    />
                    <TextField
                        select
                        label="Status"
                        value={state.status ?? ''}
                        size="small"
                        onChange={(event) =>
                            change({
                                status: (event.target.value || undefined) as
                                    ProductStatus | undefined,
                            })
                        }
                    >
                        <MenuItem value="">All statuses</MenuItem>
                        <MenuItem value="ACTIVE">Active</MenuItem>
                        <MenuItem value="DRAFT">Draft</MenuItem>
                    </TextField>
                    <Autocomplete
                        options={attributes.data ?? []}
                        value={attributeValue}
                        getOptionLabel={(option) => capitalizeFirst(option.name)}
                        isOptionEqualToValue={(a, b) => a.code === b.code}
                        onChange={(_, option) =>
                            change({ attributeCode: option?.code, dictionaryValueId: undefined })
                        }
                        loading={attributes.isFetching}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                label="Dictionary attribute"
                                placeholder="All attributes"
                                error={invalidAttribute}
                                size="small"
                            />
                        )}
                    />
                    {definition?.dictionaryId ? (
                        <DictionaryValueFilter
                            dictionaryId={definition.dictionaryId}
                            valueId={state.dictionaryValueId}
                            onChange={(value) => change({ dictionaryValueId: value })}
                        />
                    ) : (
                        <TextField
                            label="Dictionary value"
                            value={
                                state.dictionaryValueId === undefined
                                    ? ''
                                    : `Value #${state.dictionaryValueId}`
                            }
                            placeholder="Select an attribute first"
                            disabled
                            size="small"
                        />
                    )}
                </Box>
            </Collapse>
            {!expanded && !valid && (
                <Alert severity="warning">A filter is invalid. Expand Filters to correct it.</Alert>
            )}
            <Stack
                spacing={1}
                sx={{ mt: 1 }}
            >
                {invalidCategory && (
                    <Alert
                        severity="warning"
                        action={
                            <Button
                                color="inherit"
                                onClick={() => change({ categoryId: undefined })}
                            >
                                Remove category filter
                            </Button>
                        }
                    >
                        This category no longer exists. The URL filter has been preserved.
                    </Alert>
                )}
                {invalidAttribute && (
                    <Alert
                        severity="warning"
                        action={
                            <Button
                                color="inherit"
                                onClick={() =>
                                    change({
                                        attributeCode: undefined,
                                        dictionaryValueId: undefined,
                                    })
                                }
                            >
                                Remove attribute filter
                            </Button>
                        }
                    >
                        This dictionary attribute does not exist. The URL filter has been preserved.
                    </Alert>
                )}
                {categories.error && (
                    <QueryError
                        error={categories.error}
                        retry={() => {
                            void categories.refetch();
                        }}
                    />
                )}
                {attributes.error && (
                    <QueryError
                        error={attributes.error}
                        retry={() => {
                            void attributes.refetch();
                        }}
                    />
                )}
            </Stack>
        </Paper>
    );
};
