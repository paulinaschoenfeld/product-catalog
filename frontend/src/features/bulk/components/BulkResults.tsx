import { Alert, Stack, Typography } from '@mui/material';
import type { BulkUpdateResponse } from '../types/bulk';
import { resultMessage, resultSeverity } from '../utils/bulk';

const reasons = {
    NOT_FOUND: 'Product no longer exists.',
    NOT_APPLICABLE: 'Attribute does not apply to the product category.',
    VALIDATION: 'Product validation failed.',
    VERSION_CONFLICT: 'Product was modified concurrently.',
    WRITE_ERROR: 'Product could not be updated.',
};
export const BulkResults = ({ result }: { result: BulkUpdateResponse }) => (
    <Stack spacing={2}>
        <Alert severity={resultSeverity(result)}>{resultMessage(result)}</Alert>
        <Typography>Total products: {result.total}</Typography>
        <Typography>Updated: {result.updated}</Typography>
        <Typography>Skipped: {result.skipped}</Typography>
        <Typography>Failed: {result.failed}</Typography>
        {result.problems.map((problem) => (
            <Stack
                key={problem.reason}
                spacing={0.5}
            >
                <Typography>
                    {reasons[problem.reason]} Count: {problem.count}
                </Typography>
                {problem.examples.length > 0 && (
                    <Typography variant="body2">
                        Example EANs (sample only): {problem.examples.join(', ')}
                    </Typography>
                )}
            </Stack>
        ))}
    </Stack>
);
