import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Snackbar } from '@mui/material';
import type { AlertColor } from '@mui/material';
import { NotificationContext } from '../hooks/useNotification';

export const NotificationProvider = ({ children }: { children: ReactNode }) => {
    const [queue, setQueue] = useState<{ message: string; severity: AlertColor; id: number }[]>([]);
    const notify = useCallback((message: string, severity: AlertColor = 'info') => {
        setQueue((items) => [...items, { message, severity, id: Date.now() + Math.random() }]);
    }, []);
    const close = () => setQueue((items) => items.slice(1));
    const current = queue[0];
    return (
        <NotificationContext value={notify}>
            {children}
            {current && (
                <Snackbar
                    key={current.id}
                    open
                    autoHideDuration={current.severity === 'success' ? 5000 : 8000}
                    onClose={(_, reason) => {
                        if (reason !== 'clickaway') close();
                    }}
                >
                    <Alert
                        severity={current.severity}
                        onClose={close}
                        variant="filled"
                    >
                        {current.message}
                    </Alert>
                </Snackbar>
            )}
        </NotificationContext>
    );
};
