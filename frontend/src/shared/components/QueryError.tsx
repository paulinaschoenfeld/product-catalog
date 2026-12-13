import { Alert, Button, Stack, Typography } from '@mui/material';
import { ApiError } from '../../api/client';

export const QueryError = ({ error, retry }: { error: Error; retry: () => void }) => {
    return (
        <Alert
            severity="error"
            action={
                <Button
                    color="inherit"
                    size="small"
                    onClick={retry}
                >
                    Retry
                </Button>
            }
        >
            <Stack spacing={0.5}>
                <Typography variant="body2">
                    {error instanceof ApiError
                        ? error.message
                        : 'Unable to connect. Check that the backend is running.'}
                </Typography>
                {error instanceof ApiError &&
                    error.problem.errors &&
                    Object.entries(error.problem.errors).map(([field, message]) => (
                        <Typography
                            variant="caption"
                            key={field}
                        >
                            {field}: {message}
                        </Typography>
                    ))}
            </Stack>
        </Alert>
    );
};
