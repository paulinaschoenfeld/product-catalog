import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import { fetchDictionaryValues } from '../api';

export const useDictionarySearch = (dictionaryId: number) => {
    const [input, setInput] = useState({ id: dictionaryId, text: '' });
    if (input.id !== dictionaryId) setInput({ id: dictionaryId, text: '' });
    const text = input.id === dictionaryId ? input.text : '';
    const search = useDebouncedValue(text, 300, String(dictionaryId));
    const query = useQuery({
        queryKey: ['dictionary-values', dictionaryId, search],
        queryFn: ({ signal }) => fetchDictionaryValues(dictionaryId, search, signal),
    });
    return { query, text, setText: (text: string) => setInput({ id: dictionaryId, text }) };
};
