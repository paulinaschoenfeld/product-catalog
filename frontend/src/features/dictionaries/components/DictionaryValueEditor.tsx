import { useRef, useState } from 'react';
import type { Ref } from 'react';
import {
    Alert,
    Autocomplete,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    TextField,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../../api/client';
import type { DictionaryValue } from '../../../types/dictionary';
import { useNotification } from '../../../shared/hooks/useNotification';
import { QueryError } from '../../../shared/components/QueryError';
import { createDictionaryValue } from '../api';
import { useDictionarySearch } from '../hooks/useDictionarySearch';

interface Props {
    dictionaryId: number;
    value: DictionaryValue | null;
    selectedValues?: DictionaryValue[];
    onValuesChange?: (values: DictionaryValue[]) => void;
    onChange: (value: DictionaryValue | null) => void;
    label: string;
    error?: string;
    disabled?: boolean;
    onBlur?: () => void;
    inputRef?: Ref<HTMLInputElement>;
    inputId?: string;
    labelId?: string;
}
export const DictionaryValueEditor = ({
    dictionaryId,
    value,
    selectedValues,
    onValuesChange,
    onChange,
    label,
    error,
    disabled = false,
    onBlur,
    inputRef,
    inputId,
    labelId,
}: Props) => {
    const { query, text, setText } = useDictionarySearch(dictionaryId);
    const [typing, setTyping] = useState({ dictionaryId, active: false });
    const client = useQueryClient();
    const notify = useNotification();
    const [open, setOpen] = useState(false);
    const [newValue, setNewValue] = useState('');
    const [validation, setValidation] = useState('');
    const locked = useRef(false);
    const mutation = useMutation({
        mutationFn: (text: string) => createDictionaryValue(dictionaryId, text),
        retry: false,
    });
    const selected = value?.dictionaryId === dictionaryId ? value : null;
    const multiple = selectedValues !== undefined;
    const selections = (selectedValues ?? (selected ? [selected] : [])).filter(
        (v) => v.dictionaryId === dictionaryId,
    );
    const options = [...(query.data?.content ?? []).filter((v) => v.dictionaryId === dictionaryId)];
    for (const item of selections)
        if (!options.some((v) => v.id === item.id)) options.unshift(item);
    const create = async () => {
        if (locked.current) return;
        if (!newValue.trim()) {
            setValidation('Enter a nonblank value.');
            return;
        }
        locked.current = true;
        try {
            const created = await mutation.mutateAsync(newValue);
            client.setQueryData(['dictionary-value', dictionaryId, created.id], created);
            void client.invalidateQueries({ queryKey: ['dictionary-values', dictionaryId] });
            if (multiple) onValuesChange?.([...selections, created]);
            else onChange(created);
            setOpen(false);
            setText('');
            notify('Dictionary value created successfully.', 'success');
        } catch {
            notify('Failed to create dictionary value.', 'error');
        } finally {
            locked.current = false;
        }
    };
    return (
        <Stack spacing={1}>
            <Autocomplete<DictionaryValue, boolean>
                multiple={multiple}
                disabled={disabled}
                inputValue={
                    typing.dictionaryId === dictionaryId && typing.active
                        ? text
                        : multiple
                          ? ''
                          : (selected?.value ?? '')
                }
                options={options}
                value={multiple ? selections : selected}
                getOptionLabel={(v) => v.value}
                isOptionEqualToValue={(a, b) => a.id === b.id && a.dictionaryId === b.dictionaryId}
                filterOptions={(items) => items}
                loading={query.isFetching}
                onInputChange={(_, text, reason) => {
                    if (reason === 'input' || reason === 'clear') {
                        setTyping({ dictionaryId, active: true });
                        setText(text);
                    } else {
                        setTyping({ dictionaryId, active: false });
                        setText('');
                    }
                }}
                onChange={(_, option) => {
                    if (Array.isArray(option)) onValuesChange?.(option);
                    else onChange(option);
                    setTyping({ dictionaryId, active: false });
                    setText('');
                }}
                renderInput={(params) => (
                    <TextField
                        {...params}
                        inputRef={inputRef}
                        onBlur={onBlur}
                        label={labelId ? undefined : label}
                        slotProps={{
                            ...params.slotProps,
                            htmlInput: {
                                ...params.slotProps.htmlInput,
                                id: inputId ?? params.id,
                                'aria-labelledby': labelId,
                            },
                        }}
                        error={!!error}
                        helperText={error ?? 'Searches up to 20 matching values'}
                    />
                )}
            />
            {query.error && (
                <QueryError
                    error={query.error}
                    retry={() => {
                        void query.refetch();
                    }}
                />
            )}
            <Button
                disabled={disabled}
                sx={{ alignSelf: 'flex-start' }}
                onClick={() => {
                    setOpen(true);
                    setNewValue('');
                    setValidation('');
                    mutation.reset();
                }}
            >
                Create dictionary value
            </Button>
            <Dialog
                open={open}
                onClose={() => {
                    if (!mutation.isPending) setOpen(false);
                }}
                fullWidth
                maxWidth="xs"
            >
                <DialogTitle>Add dictionary value</DialogTitle>
                <DialogContent>
                    <Stack
                        spacing={2}
                        sx={{ pt: 1 }}
                    >
                        <Alert severity="info">
                            This value is saved separately and remains available if you cancel
                            product editing.
                        </Alert>
                        <TextField
                            autoFocus
                            label="New value"
                            value={newValue}
                            disabled={mutation.isPending}
                            onChange={(e) => setNewValue(e.target.value)}
                            error={!!validation}
                            helperText={validation}
                        />
                        {mutation.error && (
                            <Alert severity="error">
                                {mutation.error instanceof ApiError && mutation.error.status === 409
                                    ? 'This value already exists. Cancel and search for the existing value.'
                                    : mutation.error.message}
                            </Alert>
                        )}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button
                        disabled={mutation.isPending}
                        onClick={() => setOpen(false)}
                    >
                        Cancel
                    </Button>
                    <Button
                        disabled={mutation.isPending}
                        onClick={() => {
                            void create();
                        }}
                    >
                        {mutation.isPending ? 'Adding...' : 'Add value'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Stack>
    );
};
