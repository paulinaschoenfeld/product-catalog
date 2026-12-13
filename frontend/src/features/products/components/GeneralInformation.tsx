import { Controller, useFormContext } from 'react-hook-form';
import { Box, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import type { ProductFormModel } from '../types/form';
import { useFieldError } from '../hooks/useFieldError';

export const GeneralInformation = ({
    editing,
    disabled,
}: {
    editing: boolean;
    disabled: boolean;
}) => {
    const { control } = useFormContext<ProductFormModel>();
    const nameError = useFieldError('name');
    const eanError = useFieldError('ean');
    const statusError = useFieldError('status');
    return (
        <Paper
            variant="outlined"
            sx={{ p: 3 }}
        >
            <Stack spacing={3}>
                <Typography
                    variant="h6"
                    component="h2"
                >
                    General information
                </Typography>
                <Controller
                    control={control}
                    name="name"
                    render={({ field: { ref, ...field } }) => (
                        <TextField
                            {...field}
                            inputRef={ref}
                            label="Product name"
                            required
                            disabled={disabled}
                            error={!!nameError}
                            helperText={nameError}
                        />
                    )}
                />
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                        gap: 3,
                    }}
                >
                    <Controller
                        control={control}
                        name="ean"
                        render={({ field: { ref, ...field } }) => (
                            <TextField
                                {...field}
                                inputRef={ref}
                                label="EAN"
                                required
                                disabled={disabled}
                                error={!!eanError}
                                helperText={
                                    eanError ??
                                    (editing
                                        ? 'EAN cannot be changed.'
                                        : '1 to 13 digits; leading zeros are preserved.')
                                }
                                slotProps={{
                                    input: { readOnly: editing },
                                    htmlInput: { inputMode: 'numeric' },
                                }}
                            />
                        )}
                    />
                    <Controller
                        control={control}
                        name="status"
                        render={({ field: { ref, ...field } }) => (
                            <TextField
                                {...field}
                                inputRef={ref}
                                select
                                label="Status"
                                disabled={disabled}
                                error={!!statusError}
                                helperText={statusError}
                            >
                                <MenuItem value="DRAFT">Draft</MenuItem>
                                <MenuItem value="ACTIVE">Active</MenuItem>
                            </TextField>
                        )}
                    />
                </Box>
            </Stack>
        </Paper>
    );
};
