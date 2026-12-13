import { Controller, useFormContext } from 'react-hook-form';
import { Alert, Autocomplete, Paper, Stack, TextField, Typography } from '@mui/material';
import type { CategoryOption } from '../../categories/types/category-option';
import type { ProductFormModel } from '../types/form';
import { useFieldError } from '../hooks/useFieldError';

export const CategorySection = ({
    categories,
    disabled,
    loading,
    error,
    onSelect,
}: {
    categories: CategoryOption[];
    disabled: boolean;
    loading: boolean;
    error: string;
    onSelect: (id: number) => Promise<void>;
}) => {
    const { control } = useFormContext<ProductFormModel>();
    const fieldError = useFieldError('categoryId');
    return (
        <Paper
            variant="outlined"
            sx={{ p: 3 }}
        >
            <Stack spacing={2}>
                <Typography
                    variant="h6"
                    component="h2"
                >
                    Category
                </Typography>
                <Controller
                    control={control}
                    name="categoryId"
                    render={({ field }) => (
                        <Autocomplete
                            disabled={disabled}
                            disableClearable={field.value !== null}
                            options={categories}
                            value={categories.find((c) => c.id === field.value) ?? null}
                            getOptionLabel={(c) => c.label}
                            isOptionEqualToValue={(a, b) => a.id === b.id}
                            onChange={(_, option) => {
                                if (option) void onSelect(option.id);
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    inputRef={field.ref}
                                    onBlur={field.onBlur}
                                    name={field.name}
                                    label="Category"
                                    required
                                    error={!!fieldError}
                                    helperText={fieldError}
                                />
                            )}
                        />
                    )}
                />
                {loading && <Typography role="status">Loading category attributes...</Typography>}
                {error && <Alert severity="error">{error} Select a category again to retry.</Alert>}
            </Stack>
        </Paper>
    );
};
