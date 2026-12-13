import { filterSummary } from '../utils/bulk';
import { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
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
                    disabled={!ready || selection.count === 0}
                    onClick={() => {
                        const snapshot = structuredClone(selection.selection);
                        if (snapshot.mode === 'FILTERED') snapshot.estimatedCount = total;
                        setScope({
                            selection: snapshot,
                            summary:
                                snapshot.mode === 'EXPLICIT'
                                    ? 'Only the explicitly selected EANs will be targeted.'
                                    : filterSummary(snapshot.filter),
                        });
                    }}
                >
                    Bulk update
                </Button>
            </Box>
            {scope && (
                <BulkUpdateDialog
                    scope={scope}
                    ready={ready}
                    onClose={() => setScope(null)}
                    onComplete={selection.clear}
                />
            )}
        </Box>
    );
};
