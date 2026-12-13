import { useMemo, useState } from 'react';
import { Alert, Autocomplete, Button, CircularProgress, Stack, TextField } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../../../api/client';
import type { DictionaryValue } from '../../../types/dictionary';
import { fetchDictionaryValue, fetchDictionaryValues } from '../api';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import { QueryError } from '../../../shared/components/QueryError';

interface DictionaryValueFilterProps {
    dictionaryId: number;
    valueId?: number;
    onChange: (id?: number) => void;
}

export const DictionaryValueFilter = ({
    dictionaryId,
    valueId,
    onChange,
}: DictionaryValueFilterProps) => {
    const selected = useQuery({
        queryKey: ['dictionary-value', dictionaryId, valueId],
        queryFn: ({ signal }) => fetchDictionaryValue(dictionaryId, valueId!, signal),
        enabled: valueId !== undefined,
    });

    const invalid = selected.error instanceof ApiError && selected.error.status === 404;
    const label =
        valueId === undefined
            ? ''
            : (selected.data?.value ??
              (invalid ? `Unknown value (#${valueId})` : `Value #${valueId}`));

    const selectionKey = `${dictionaryId}:${valueId ?? ''}`;
    const [input, setInput] = useState({ selectionKey, label, text: label, editing: false });

    if (input.selectionKey !== selectionKey) {
        setInput({ selectionKey, label, text: label, editing: false });
    } else if (input.label !== label) {
        setInput({ ...input, label, text: input.editing ? input.text : label });
    }

    const editingCurrentSelection = input.selectionKey === selectionKey && input.editing;
    const search = useDebouncedValue(editingCurrentSelection ? input.text : '', 300, selectionKey);
    const values = useQuery({
        queryKey: ['dictionary-values', dictionaryId, search],
        queryFn: ({ signal }) => fetchDictionaryValues(dictionaryId, search, signal),
    });

    const value = useMemo<DictionaryValue | null>(
        () =>
            valueId === undefined
                ? null
                : (selected.data ?? { id: valueId, dictionaryId, value: label }),
        [valueId, dictionaryId, selected.data, label],
    );

    const options = useMemo(() => {
        const options = [...(values.data?.content ?? [])];
        if (value && !options.some((option) => option.id === value.id)) options.unshift(value);
        return options;
    }, [values.data, value]);

    return (
        <Stack spacing={1}>
            <Autocomplete
                options={options}
                value={value}
                inputValue={input.text}
                getOptionLabel={(option) => option.value}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                filterOptions={(options) => options}
                onInputChange={(_, text, reason) => {
                    if (reason === 'input' || reason === 'clear') {
                        setInput({ ...input, text, editing: true });
                    } else if (reason === 'selectOption' || reason === 'blur') {
                        setInput({ ...input, text, editing: false });
                    }
                }}
                onChange={(_, option) => onChange(option?.id)}
                loading={values.isFetching}
                noOptionsText="No matching values"
                renderInput={(params) => (
                    <TextField
                        {...params}
                        size="small"
                        label="Dictionary value"
                        error={invalid}
                        placeholder="Search dictionary"
                        helperText="Searches up to 20 matching values"
                        slotProps={{
                            ...params.slotProps,
                            input: {
                                ...params.slotProps.input,
                                endAdornment: (
                                    <>
                                        {values.isFetching && <CircularProgress size={16} />}
                                        {params.slotProps.input.endAdornment}
                                    </>
                                ),
                            },
                        }}
                    />
                )}
            />
            {invalid ? (
                <Alert
                    severity="warning"
                    action={
                        <Button
                            color="inherit"
                            onClick={() => onChange(undefined)}
                        >
                            Remove value filter
                        </Button>
                    }
                >
                    This value does not exist in the selected dictionary. The URL filter has been
                    preserved.
                </Alert>
            ) : (
                selected.error && (
                    <QueryError
                        error={selected.error}
                        retry={() => {
                            void selected.refetch();
                        }}
                    />
                )
            )}
            {values.error && (
                <QueryError
                    error={values.error}
                    retry={() => {
                        void values.refetch();
                    }}
                />
            )}
        </Stack>
    );
};
