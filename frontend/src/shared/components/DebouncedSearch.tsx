import { useEffect, useState } from 'react';
import { TextField } from '@mui/material';

interface DebouncedSearchProps {
    value: string;
    onCommit: (value: string) => void;
    navigationKey?: string;
}

export const DebouncedSearch = ({ value, onCommit, navigationKey = '' }: DebouncedSearchProps) => {
    const [input, setInput] = useState({ text: value, source: value, navigationKey });

    // Reconcile external navigation before committing a render. The DOM input stays mounted.
    // This also cancels a draft when Clear navigates to the same committed search value.
    if (input.source !== value || input.navigationKey !== navigationKey) {
        setInput({ text: value, source: value, navigationKey });
    }

    useEffect(() => {
        if (input.source !== value || input.navigationKey !== navigationKey || input.text === value)
            return;
        const timer = setTimeout(() => onCommit(input.text), 300);
        return () => clearTimeout(timer);
    }, [input, value, navigationKey, onCommit]);

    return (
        <TextField
            label="Search products"
            placeholder="Product name or EAN"
            value={input.text}
            onChange={(event) => setInput({ ...input, text: event.target.value })}
            fullWidth
            size="small"
        />
    );
};
