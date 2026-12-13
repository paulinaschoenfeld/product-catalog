import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CssBaseline, ThemeProvider } from '@mui/material';
import type { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { theme } from './theme';
import { NotificationProvider } from '../shared/components/NotificationProvider';

const client = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30000,
            retry: (count, error) =>
                count < 1 && (!(error instanceof ApiError) || error.status >= 500),
        },
    },
});

export const Providers = ({ children }: { children: ReactNode }) => {
    return (
        <QueryClientProvider client={client}>
            <ThemeProvider theme={theme}>
                <CssBaseline />
                <NotificationProvider>{children}</NotificationProvider>
            </ThemeProvider>
        </QueryClientProvider>
    );
};
