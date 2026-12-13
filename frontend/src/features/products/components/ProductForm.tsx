import { capitalizeFirst, formatDate } from '../../../shared/utils/presentation';
import { useEffect, useRef, useState } from 'react';
import { FormProvider, useFieldArray, useWatch } from 'react-hook-form';
import { useBeforeUnload, useBlocker, useNavigate } from 'react-router-dom';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import type { ProductResponse } from '../../../types/product';
import type { EffectiveAttribute } from '../../../types/attribute';
import type { CategoryOption } from '../../categories/types/category-option';
import { useProductEditor } from '../hooks/useProductEditor';
import { lostAttributes } from '../utils/form';
import { AttributeFields } from './AttributeFields';
import { ConfirmDialog } from './ConfirmDialog';
import { GeneralInformation } from './GeneralInformation';
import { CategorySection } from './CategorySection';
import { SaveFeedback } from './SaveFeedback';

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
        formState: { isDirty, isValid, isValidating },
    } = form;
    const attributes = useWatch({ control, name: 'attributes' });
    const { fields } = useFieldArray({ control, name: 'attributes' });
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
    const reason = busy
        ? editor.isSaving
            ? 'Saving product...'
            : 'Loading the latest product...'
        : editor.categoryLoading
          ? 'Wait for the category attributes to load.'
          : editor.pendingCategory
            ? 'Confirm or cancel the category change before saving.'
            : editor.categoryError
              ? 'Retry category loading before saving.'
              : !isValid
                ? 'Enter a valid product name, EAN and category, and correct all supplied attribute values. Active products also need every required attribute.'
                : isValidating
                  ? 'Validating product...'
                  : '';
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
                    <span aria-hidden="true">&#8592;</span> Back to products
                </Button>
                <Box>
                    <Typography
                        variant="h4"
                        component="h1"
                    >
                        {product ? 'Edit product' : 'Add product'}
                    </Typography>
                    {product && (
                        <Typography
                            component="div"
                            color="text.secondary"
                            sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}
                        >
                            <span>EAN: {product.ean}</span>
                            <span>Last modified: {formatDate(editor.updatedAt!)}</span>
                        </Typography>
                    )}
                </Box>
                <Box
                    component="form"
                    noValidate
                    onSubmit={form.handleSubmit(editor.save, editor.invalidSubmit)}
                >
                    <Box
                        component="fieldset"
                        disabled={busy}
                        sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
                    >
                        <Stack spacing={3}>
                            <GeneralInformation
                                editing={!!product}
                                disabled={busy}
                            />
                            <CategorySection
                                categories={categories}
                                disabled={busy}
                                loading={editor.categoryLoading}
                                error={editor.categoryError}
                                onSelect={editor.selectCategory}
                            />
                            <Paper
                                variant="outlined"
                                sx={{ p: 3 }}
                            >
                                <Stack spacing={3}>
                                    <Typography
                                        variant="h6"
                                        component="h2"
                                    >
                                        Product attributes
                                    </Typography>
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
                                    <Box
                                        sx={{
                                            display: 'grid',
                                            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                                            gap: 3,
                                            alignItems: 'start',
                                        }}
                                    >
                                        {fields.map((field, index) => (
                                            <AttributeFields
                                                disabled={busy}
                                                key={field.id}
                                                index={index}
                                            />
                                        ))}
                                    </Box>
                                </Stack>
                            </Paper>
                            <SaveFeedback
                                definitionsReady={
                                    !editor.categoryLoading &&
                                    !editor.categoryError &&
                                    !editor.pendingCategory
                                }
                                reason={reason}
                                error={editor.error}
                                conflict={editor.conflict}
                                onReload={() => setReloadOpen(true)}
                                disabled={busy}
                            />
                            <Stack
                                direction="row"
                                spacing={2}
                                sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}
                            >
                                <Button
                                    onClick={() => {
                                        void navigate(returnUrl);
                                    }}
                                >
                                    Cancel
                                </Button>
                                {!isValid && (
                                    <Button
                                        disabled={busy}
                                        onClick={() => {
                                            void form.handleSubmit(
                                                () => undefined,
                                                editor.invalidSubmit,
                                            )();
                                        }}
                                    >
                                        Review errors
                                    </Button>
                                )}
                                <Button
                                    variant="contained"
                                    type="submit"
                                    disabled={!!reason}
                                    aria-describedby={reason ? 'save-disabled-reason' : undefined}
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
                                        {capitalizeFirst(a.definition.name)}:{' '}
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
