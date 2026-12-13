import { useEffect, useState } from 'react';

export const useDebouncedValue = <T>(value: T, delay = 300, resetKey = ''): T => {
    const [debounced, setDebounced] = useState({ value, resetKey });
    useEffect(() => {
        const timer = setTimeout(() => setDebounced({ value, resetKey }), delay);
        return () => clearTimeout(timer);
    }, [value, delay, resetKey]);
    if (debounced.resetKey !== resetKey) {
        setDebounced({ value, resetKey });
        return value;
    }
    return debounced.value;
};
