import { useState } from 'react';
import { FormProvider, useFieldArray, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import {
    Alert,
    Autocomplete,
    Button,
    Checkbox,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { capitalizeFirst } from '../../../shared/utils/presentation';
import { QueryError } from '../../../shared/components/QueryError';
import { AttributeFields } from '../../products/components/AttributeFields';
import { emptyValue } from '../../products/utils/form';
import { formIssues } from '../../products/utils/validation';
import { fetchAttributes } from '../api';
import { useBulkUpdate } from '../hooks/useBulkUpdate';
import type { BulkScope } from '../types/bulk';
import { selectionCount } from '../utils/bulk';
import { BulkResults } from './BulkResults';

export const BulkUpdateDialog = ({
    scope,
    ready,
    onClose,
    onComplete,
    scopeChanged = false,
}: {
    scope: BulkScope;
    ready: boolean;
    onClose: () => void;
    onComplete: () => void;
    scopeChanged?: boolean;
}) => {
    const editor = useBulkUpdate(scope, onComplete, ready);
    const { form, mutation } = editor;
    const { fields, replace } = useFieldArray({ control: form.control, name: 'attributes' });
    const attributes = useWatch({ control: form.control, name: 'attributes' });
    const [confirmation, setConfirmation] = useState('');
    const [catalogConfirmed, setCatalogConfirmed] = useState(false);
    const fingerprint = JSON.stringify(attributes);
    const confirmed = confirmation === fingerprint;
    const wholeCatalog =
        scope.selection.mode === 'FILTERED' && Object.keys(scope.selection.filter).length === 0;
    const definitions = useQuery({
        queryKey: ['attributes', 'all'],
        queryFn: ({ signal }) => fetchAttributes(signal),
    });
    const busy = mutation.isPending;
    const disabled =
        busy ||
        editor.unknown ||
        !ready ||
        !form.formState.isValid ||
        form.formState.isValidating ||
        !confirmed ||
        (wholeCatalog && !catalogConfirmed) ||
        !definitions.isSuccess;
    const issues = formIssues(form.formState.errors, form.getValues());
    return (
        <Dialog
            open
            fullWidth
            maxWidth="sm"
            onClose={() => {
                if (!busy) onClose();
            }}
            aria-labelledby="bulk-title"
        >
            <DialogTitle id="bulk-title">Bulk update products</DialogTitle>
            <DialogContent>
                {mutation.data ? (
                    <BulkResults result={mutation.data} />
                ) : (
                    <FormProvider {...form}>
                        <Stack
                            spacing={2}
                            sx={{ pt: 1 }}
                        >
                            <Typography>
                                {selectionCount(scope.selection).toLocaleString('en-GB')}{' '}
                                {scope.selection.mode === 'EXPLICIT'
                                    ? 'selected products'
                                    : 'matching products (estimated)'}
                            </Typography>
                            <Typography>{scope.summary}</Typography>
                            {scope.selection.mode === 'FILTERED' && (
                                <Alert severity="info">
                                    The count is an estimate from the current read. The server
                                    determines matching products when the operation starts.
                                </Alert>
                            )}
                            {wholeCatalog && (
                                <Alert severity="warning">
                                    This operation covers the entire catalog.
                                </Alert>
                            )}
                            <Alert severity="warning">
                                Replaces the entire value set of one attribute. Other attributes,
                                category and status are preserved. Products where the attribute does
                                not apply are skipped.
                            </Alert>
                            {definitions.isPending && (
                                <CircularProgress aria-label="Loading attributes" />
                            )}
                            {definitions.error && (
                                <QueryError
                                    error={definitions.error}
                                    retry={() => {
                                        void definitions.refetch();
                                    }}
                                />
                            )}
                            <Autocomplete
                                options={definitions.data ?? []}
                                value={attributes[0]?.definition ?? null}
                                disabled={busy || editor.unknown}
                                getOptionLabel={(a) => capitalizeFirst(a.name)}
                                isOptionEqualToValue={(a, b) => a.code === b.code}
                                renderOption={({ key, ...props }, a) => (
                                    <li
                                        key={key}
                                        {...props}
                                    >
                                        {capitalizeFirst(a.name)} — {a.type}
                                        {a.multiValued ? ' | Multiple values' : ' | Single value'}
                                    </li>
                                )}
                                onChange={(_, definition) => {
                                    editor.clearServerErrors();
                                    form.clearErrors();
                                    replace(
                                        definition
                                            ? [
                                                  {
                                                      definition: {
                                                          ...definition,
                                                          required: false,
                                                      },
                                                      values: [emptyValue()],
                                                  },
                                              ]
                                            : [],
                                    );
                                    void form.trigger();
                                }}
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="Attribute to update"
                                    />
                                )}
                            />
                            {fields.map((field, index) => (
                                <AttributeFields
                                    key={field.id}
                                    index={index}
                                    disabled={busy || editor.unknown}
                                />
                            ))}
                            {attributes[0]?.definition.type === 'NUMBER' && (
                                <Typography variant="body2">
                                    Use decimal or exponent notation, for example 12.5 or 1e3.
                                    Precision is preserved.
                                </Typography>
                            )}
                            {issues
                                .filter((issue) => issue.type === 'server')
                                .map((issue) => (
                                    <Alert
                                        key={issue.path}
                                        severity="error"
                                    >
                                        {issue.message}
                                    </Alert>
                                ))}
                            <Typography variant="subtitle2">Replacement values</Typography>
                            <Typography sx={{ overflowWrap: 'anywhere' }}>
                                {attributes[0]?.values
                                    .map(
                                        (v) =>
                                            v.dictionary?.value ??
                                            (attributes[0]?.definition.type === 'BOOLEAN'
                                                ? v.value === 'true'
                                                    ? 'Yes'
                                                    : v.value === 'false'
                                                      ? 'No'
                                                      : '(not set)'
                                                : v.value || '(empty)'),
                                    )
                                    .join(', ') || 'No values selected'}
                            </Typography>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={confirmed}
                                        disabled={busy || editor.unknown}
                                        onChange={(_, checked) =>
                                            setConfirmation(checked ? fingerprint : '')
                                        }
                                    />
                                }
                                label="I confirm replacing existing values with the values shown above for this product selection."
                            />
                            {wholeCatalog && (
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={catalogConfirmed}
                                            disabled={busy || editor.unknown}
                                            onChange={(_, checked) => setCatalogConfirmed(checked)}
                                        />
                                    }
                                    label="I confirm updating all matching products in the entire catalog."
                                />
                            )}
                            {!ready && (
                                <Alert severity="warning">
                                    {scopeChanged
                                        ? 'Selection criteria changed. Close and reopen Bulk update to review the current scope.'
                                        : 'Wait for current valid results before updating.'}
                                </Alert>
                            )}
                            {!form.formState.isValid && (
                                <Typography color="text.secondary">
                                    Select an attribute and enter 1 to 1000 valid values. Empty
                                    values cannot clear an attribute.
                                </Typography>
                            )}
                            {editor.error && <Alert severity="error">{editor.error}</Alert>}
                            {busy && (
                                <Alert
                                    severity="info"
                                    icon={<CircularProgress size={20} />}
                                >
                                    Updating products. This synchronous operation may take time. It
                                    cannot be cancelled. Keep this page open.
                                </Alert>
                            )}
                        </Stack>
                    </FormProvider>
                )}
            </DialogContent>
            <DialogActions>
                <Button
                    disabled={busy}
                    onClick={onClose}
                >
                    {mutation.data || editor.unknown ? 'Close' : 'Cancel'}
                </Button>
                {!mutation.data && (
                    <Button
                        variant="contained"
                        disabled={disabled}
                        onClick={() => {
                            void editor.execute();
                        }}
                    >
                        {busy ? 'Updating products…' : 'Update products'}
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    );
};
