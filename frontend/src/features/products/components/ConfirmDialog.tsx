import type { ReactNode } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
export const ConfirmDialog = ({
    open,
    title,
    children,
    confirmLabel,
    onCancel,
    onConfirm,
}: {
    open: boolean;
    title: string;
    children: ReactNode;
    confirmLabel: string;
    onCancel: () => void;
    onConfirm: () => void;
}) => (
    <Dialog
        open={open}
        onClose={onCancel}
        fullWidth
        maxWidth="sm"
    >
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>{children}</DialogContent>
        <DialogActions>
            <Button onClick={onCancel}>Cancel</Button>
            <Button
                onClick={onConfirm}
                variant="contained"
            >
                {confirmLabel}
            </Button>
        </DialogActions>
    </Dialog>
);
