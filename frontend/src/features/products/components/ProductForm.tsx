import { useEffect, useRef, useState } from 'react';
import { Controller, FormProvider, useFieldArray, useWatch } from 'react-hook-form';
import { useBeforeUnload, useBlocker, useNavigate } from 'react-router-dom';
import {
    Alert,
    Autocomplete,
    Box,
    Button,
    Chip,
    MenuItem,
    Paper,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import type { ProductResponse } from '../../../types/product';
import type { EffectiveAttribute } from '../../../types/attribute';
import type { CategoryOption } from '../../categories/types/category-option';
import { useProductEditor } from '../hooks/useProductEditor';
import { formCompleteness, lostAttributes } from '../utils/form';
import { Completeness } from './Completeness';
import { AttributeFields } from './AttributeFields';
import { ConfirmDialog } from './ConfirmDialog';

export const ProductForm = ({
    product,
    definitions,
    categories,
    returnUrl,
}: {
    product?: ProductResponse;
    definitions: EffectiveAttribute[];
    categories: CategoryOption[];
    returnUrl: string;
}) => {
    const navigate = useNavigate();
    const saved = useRef(false);
    const editor = useProductEditor(product, definitions, () => {
        saved.current = true;
        void navigate(returnUrl);
    });
    const { form } = editor;
    const {
        control,
        register,
        formState: { errors, isDirty },
    } = form;
    const attributes = useWatch({ control, name: 'attributes' });
    const status = useWatch({ control, name: 'status' });
    const { fields } = useFieldArray({ control, name: 'attributes' });
    const complete = formCompleteness(attributes);
    const [reloadOpen, setReloadOpen] = useState(false);
    const [reloading, setReloading] = useState(false);
    const blocked = useBlocker(() => !saved.current && (isDirty || editor.isSaving));
    useBeforeUnload((event) => {
        if (!saved.current && isDirty) {
            event.preventDefault();
            event.returnValue = '';
        }
    });
    useEffect(
        () => () => {
            saved.current = false;
        },
        [],
    );
    const busy = editor.isSaving || reloading;
    return (
        <FormProvider {...form}>
            <Stack
                spacing={3}
                sx={{ maxWidth: 1000, mx: 'auto' }}
            >
                <Button
                    disabled={busy}
                    sx={{ alignSelf: 'flex-start' }}
                    onClick={() => {
                        void navigate(returnUrl);
                    }}
                >
                    ← Back to products
                </Button>
                <Stack
                    direction="row"
                    sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                >
                    <Box>
                        <Typography
                            variant="h4"
                            component="h1"
                        >
                            {product ? 'Edit product' : 'Add product'}
                        </Typography>
                        {product && (
                            <Typography color="text.secondary">
                                EAN: {product.ean} · Last modified:{' '}
                                {new Date(editor.updatedAt!).toLocaleString('en-GB')}
                            </Typography>
                        )}
                    </Box>
                    <Chip
                        label={status === 'ACTIVE' ? 'Active' : 'Draft'}
                        color={status === 'ACTIVE' ? 'success' : 'default'}
                    />
                </Stack>
                {editor.error && <Alert severity="error">{editor.error}</Alert>}
                {errors.version && <Alert severity="error">{errors.version.message}</Alert>}
                {editor.conflict && (
                    <Alert
                        severity="error"
                        action={
                            <Button
                                disabled={busy}
                                onClick={() => setReloadOpen(true)}
                            >
                                Load latest version
                            </Button>
                        }
                    >
                        This product was modified by another user. Your unsaved values are
                        preserved. You can stay here or load the latest version.
                    </Alert>
                )}
                <Box
                    component="form"
                    noValidate
                    onSubmit={form.handleSubmit(editor.save)}
                >
                    <Box
                        component="fieldset"
                        disabled={busy}
                        sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
                    >
                        <Stack spacing={3}>
                            <Paper
                                variant="outlined"
                                sx={{ p: 3 }}
                            >
                                <Stack spacing={3}>
                                    <Typography variant="h6">General information</Typography>
                                    <TextField
                                        label="Product name"
                                        required
                                        {...register('name')}
                                        error={!!errors.name}
                                        helperText={errors.name?.message}
                                    />
                                    <TextField
                                        label="EAN"
                                        {...register('ean')}
                                        slotProps={{
                                            input: { readOnly: !!product },
                                            htmlInput: { inputMode: 'numeric' },
                                        }}
                                        error={!!errors.ean}
                                        helperText={
                                            errors.ean?.message ??
                                            (product
                                                ? 'EAN cannot be changed.'
                                                : '1 to 13 digits; leading zeros are preserved.')
                                        }
                                    />
                                </Stack>
                            </Paper>
                            <Paper
                                variant="outlined"
                                sx={{ p: 3 }}
                            >
                                <Stack spacing={2}>
                                    <Typography variant="h6">Category</Typography>
                                    <Controller
                                        control={control}
                                        name="categoryId"
                                        render={({ field }) => (
                                            <Autocomplete
                                                disabled={busy}
                                                disableClearable={field.value !== null}
                                                options={categories}
                                                value={
                                                    categories.find((c) => c.id === field.value) ??
                                                    null
                                                }
                                                getOptionLabel={(c) => c.label}
                                                isOptionEqualToValue={(a, b) => a.id === b.id}
                                                onChange={(_, option) => {
                                                    if (option)
                                                        void editor.selectCategory(option.id);
                                                }}
                                                renderInput={(params) => (
                                                    <TextField
                                                        {...params}
                                                        label="Category"
                                                        required
                                                        error={!!errors.categoryId}
                                                        helperText={errors.categoryId?.message}
                                                    />
                                                )}
                                            />
                                        )}
                                    />
                                    {editor.categoryLoading && (
                                        <Typography role="status">
                                            Loading category attributes...
                                        </Typography>
                                    )}
                                    {editor.categoryError && (
                                        <Alert severity="error">
                                            {editor.categoryError} Select a category again to retry.
                                        </Alert>
                                    )}
                                </Stack>
                            </Paper>
                            <Paper
                                variant="outlined"
                                sx={{ p: 3 }}
                            >
                                <Stack spacing={3}>
                                    <Typography variant="h6">Product attributes</Typography>
                                    <Typography color="text.secondary">
                                        Fields marked * are required for activation and may remain
                                        empty in Draft.
                                    </Typography>
                                    {!fields.length && (
                                        <Typography>
                                            {form.getValues('categoryId')
                                                ? 'This category has no attributes.'
                                                : 'Select a category to load its attributes.'}
                                        </Typography>
                                    )}
                                    {fields.map((field, index) => (
                                        <AttributeFields
                                            disabled={busy}
                                            key={field.id}
                                            index={index}
                                        />
                                    ))}
                                </Stack>
                            </Paper>
                            <Paper
                                variant="outlined"
                                sx={{ p: 3 }}
                            >
                                <Stack spacing={2}>
                                    <Typography variant="h6">Completeness and status</Typography>
                                    <Completeness {...complete} />
                                    <Controller
                                        control={control}
                                        name="status"
                                        render={({ field }) => (
                                            <TextField
                                                disabled={busy}
                                                {...field}
                                                select
                                                label="Status"
                                                error={!!errors.status}
                                                helperText={errors.status?.message}
                                            >
                                                <MenuItem value="DRAFT">Draft</MenuItem>
                                                <MenuItem value="ACTIVE">Active</MenuItem>
                                            </TextField>
                                        )}
                                    />
                                    {status === 'ACTIVE' &&
                                        complete.populated < complete.required && (
                                            <Alert severity="warning">
                                                Active products must have all required attributes
                                                populated. Complete the missing fields before
                                                saving.
                                            </Alert>
                                        )}
                                </Stack>
                            </Paper>
                            <Stack
                                direction="row"
                                spacing={2}
                                sx={{ justifyContent: 'flex-end' }}
                            >
                                <Button
                                    onClick={() => {
                                        void navigate(returnUrl);
                                    }}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    variant="contained"
                                    type="submit"
                                    disabled={
                                        busy ||
                                        editor.categoryLoading ||
                                        !!editor.categoryError ||
                                        !!editor.pendingCategory ||
                                        (status === 'ACTIVE' &&
                                            complete.populated < complete.required)
                                    }
                                >
                                    {editor.isSaving ? 'Saving...' : 'Save product'}
                                </Button>
                            </Stack>
                        </Stack>
                    </Box>
                </Box>
                <ConfirmDialog
                    open={!!editor.pendingCategory}
                    title="Confirm category change"
                    confirmLabel="Confirm category change"
                    onCancel={editor.cancelCategory}
                    onConfirm={editor.confirmCategory}
                >
                    <Typography>
                        Changing the category will remove the following attribute values. Saving the
                        product will make this change permanent.
                    </Typography>
                    <ul>
                        {editor.pendingCategory &&
                            lostAttributes(attributes, editor.pendingCategory.definitions).map(
                                (a) => (
                                    <li key={a.definition.code}>
                                        {a.definition.name}:{' '}
                                        {a.values
                                            .map((v) => v.dictionary?.value ?? v.value)
                                            .filter(Boolean)
                                            .join(', ')}
                                    </li>
                                ),
                            )}
                    </ul>
                </ConfirmDialog>
                <ConfirmDialog
                    open={blocked.state === 'blocked'}
                    title="Discard unsaved changes?"
                    confirmLabel="Discard changes"
                    onCancel={() => blocked.reset?.()}
                    onConfirm={() => {
                        if (!busy) blocked.proceed?.();
                    }}
                >
                    <Typography>Your unsaved product changes will be lost.</Typography>
                </ConfirmDialog>
                <ConfirmDialog
                    open={reloadOpen}
                    title="Replace unsaved changes?"
                    confirmLabel="Load latest version"
                    onCancel={() => setReloadOpen(false)}
                    onConfirm={() => {
                        if (reloading) return;
                        setReloadOpen(false);
                        setReloading(true);
                        void editor.reload().finally(() => setReloading(false));
                    }}
                >
                    <Typography>
                        Loading the latest version will replace all your unsaved changes.
                    </Typography>
                </ConfirmDialog>
            </Stack>
        </FormProvider>
    );
};
