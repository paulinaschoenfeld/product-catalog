import { Box, Button, FormControl, FormHelperText, Switch, Typography } from '@mui/material';
import type { Ref } from 'react';

export const BooleanValueEditor = ({
    value,
    onChange,
    onBlur,
    inputRef,
    id,
    labelId,
    disabled,
    error,
}: {
    value: string;
    onChange: (value: string) => void;
    onBlur: () => void;
    inputRef: Ref<HTMLInputElement>;
    id: string;
    labelId: string;
    disabled: boolean;
    error?: string;
}) => (
    <FormControl
        error={!!error}
        disabled={disabled}
    >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 42 }}>
            <Switch
                checked={value === 'true'}
                disabled={disabled}
                onChange={(_, checked) => onChange(String(checked))}
                onBlur={onBlur}
                slotProps={{
                    input: {
                        ref: inputRef,
                        id,
                        'aria-labelledby': labelId,
                        'aria-invalid': !!error,
                    },
                }}
            />
            <Typography>{value === '' ? 'Not set' : value === 'true' ? 'Yes' : 'No'}</Typography>
            {value === '' && (
                <Button
                    sx={{ typography: 'body1', px: 1, py: 0.5 }}
                    disabled={disabled}
                    onClick={() => onChange('false')}
                >
                    Set No
                </Button>
            )}
            {value !== '' && (
                <Button
                    sx={{ typography: 'body1', px: 1, py: 0.5 }}
                    disabled={disabled}
                    onClick={() => onChange('')}
                >
                    Clear value
                </Button>
            )}
        </Box>
        {error && <FormHelperText>{error}</FormHelperText>}
    </FormControl>
);
