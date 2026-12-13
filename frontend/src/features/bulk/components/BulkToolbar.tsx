import { useQueryClient } from '@tanstack/react-query';
import { fetchCategories } from '../../categories/api';
import { flattenCategories } from '../../categories/utils/flattenCategories';
import { fetchDictionaryValue } from '../../dictionaries/api';
import { fetchAttributes } from '../api';
import { capitalizeFirst } from '../../../shared/utils/presentation';
import { useState } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import type { BulkScope } from '../types/bulk';
import type { useBulkSelection } from '../hooks/useBulkSelection';
import { BulkUpdateDialog } from './BulkUpdateDialog';

export const BulkToolbar = ({
    selection,
    ready,
    total,
    countLabel,
}: {
    selection: ReturnType<typeof useBulkSelection>;
    ready: boolean;
    total: number;
    countLabel: string;
}) => {
    const client = useQueryClient();
    const [summaryError, setSummaryError] = useState('');
    const [opening, setOpening] = useState(false);
    const [scope, setScope] = useState<BulkScope | null>(null);
    return (
        <Box
            role="toolbar"
            aria-label="Product results"
            sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}
        >
            <Typography role="status">{countLabel}</Typography>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    flexWrap: 'wrap',
                    columnGap: 2,
                    rowGap: 1,
                    ml: 'auto',
                    maxWidth: '100%',
                }}
            >
                {selection.count > 0 && (
                    <Typography>
                        {selection.count.toLocaleString('en-GB')} selected
                        {selection.selection.mode === 'FILTERED'
                            ? ' — all matching products; individual exclusions are unavailable'
                            : ''}
                    </Typography>
                )}
                <Button
                    disabled={!ready || total === 0 || selection.selection.mode === 'FILTERED'}
                    onClick={() => selection.selectAll(total)}
                >
                    Select all {ready ? total.toLocaleString('en-GB') : '…'} matching products
                </Button>
                {selection.count > 0 && <Button onClick={selection.clear}>Clear selection</Button>}
                <Button
                    variant="outlined"
                    disabled={!ready || selection.count === 0 || opening}
                    onClick={async () => {
                        const snapshot = structuredClone(selection.selection);
                        if (snapshot.mode === 'FILTERED') snapshot.estimatedCount = total;
                        const filterKey = selection.filterKey;
                        setOpening(true);
                        setSummaryError('');
                        try {
                            let summary = 'Only the explicitly selected EANs will be targeted.';
                            if (snapshot.mode === 'FILTERED') {
                                const filter = snapshot.filter;
                                const categories = await client.fetchQuery({
                                    queryKey: ['categories'],
                                    queryFn: ({ signal }) => fetchCategories(signal),
                                    staleTime: 300000,
                                });
                                const attributes = await client.fetchQuery({
                                    queryKey: ['attributes', 'all'],
                                    queryFn: ({ signal }) => fetchAttributes(signal),
                                    staleTime: 300000,
                                });
                                const attribute = attributes.find(
                                    (a) => a.code === filter.attributeCode,
                                );
                                const value =
                                    attribute?.dictionaryId &&
                                    filter.dictionaryValueId !== undefined
                                        ? await client.fetchQuery({
                                              queryKey: [
                                                  'dictionary-value',
                                                  attribute.dictionaryId,
                                                  filter.dictionaryValueId,
                                              ],
                                              queryFn: ({ signal }) =>
                                                  fetchDictionaryValue(
                                                      attribute.dictionaryId!,
                                                      filter.dictionaryValueId!,
                                                      signal,
                                                  ),
                                              staleTime: 300000,
                                          })
                                        : null;
                                summary =
                                    [
                                        filter.search && 'Search: ' + filter.search,
                                        filter.categoryId &&
                                            'Category: ' +
                                                (flattenCategories(categories).find(
                                                    (c) => c.id === filter.categoryId,
                                                )?.label ?? 'Unavailable category'),
                                        filter.status &&
                                            'Status: ' +
                                                capitalizeFirst(filter.status.toLowerCase()),
                                        attribute &&
                                            capitalizeFirst(attribute.name) +
                                                ': ' +
                                                (value?.value ?? 'Unavailable value'),
                                    ]
                                        .filter(Boolean)
                                        .join('; ') || 'No active filters - entire catalog.';
                            }
                            setScope({ selection: snapshot, summary, filterKey });
                        } catch {
                            setSummaryError(
                                'Could not load the selection summary. Refresh the filters and try again.',
                            );
                        } finally {
                            setOpening(false);
                        }
                    }}
                >
                    Bulk update
                </Button>
            </Box>
            {summaryError && <Alert severity="error">{summaryError}</Alert>}
            {scope && (
                <BulkUpdateDialog
                    scopeChanged={
                        scope.filterKey !== undefined && scope.filterKey !== selection.filterKey
                    }
                    scope={scope}
                    ready={
                        ready &&
                        (scope.filterKey === undefined || scope.filterKey === selection.filterKey)
                    }
                    onClose={() => setScope(null)}
                    onComplete={selection.clear}
                />
            )}
        </Box>
    );
};
