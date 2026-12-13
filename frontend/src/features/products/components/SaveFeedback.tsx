import { capitalizeFirst } from '../../../shared/utils/presentation';
import { useFormContext, useWatch } from 'react-hook-form';
import { Alert, Box, Button, Link, Paper, Stack, Typography } from '@mui/material';
import type { ProductFormModel } from '../types/form';
import { formIssues, showFieldError } from '../utils/validation';
import { formCompleteness, hasValue, missingRequired } from '../utils/form';
import { Completeness } from './Completeness';
import type { FieldPath } from 'react-hook-form';

export const SaveFeedback = ({
    reason,
    error,
    conflict,
    onReload,
    disabled,
    definitionsReady,
}: {
    reason: string;
    error: string;
    conflict: boolean;
    onReload: () => void;
    disabled: boolean;
    definitionsReady: boolean;
}) => {
    const {
        control,
        getValues,
        setFocus,
        formState: { errors, touchedFields, isSubmitted, isValid },
    } = useFormContext<ProductFormModel>();
    const model = useWatch({ control }) as ProductFormModel;
    const issues = formIssues(errors, getValues()).filter((issue) =>
        showFieldError(issue.path, issue.type, touchedFields, isSubmitted, model.status),
    );
    const required = missingRequired(model.attributes);
    const focus = (path: FieldPath<ProductFormModel>) => {
        const match = /^attributes\.(\d+)\.values\.\d+\.value$/.exec(path);
        const attribute = match ? model.attributes[Number(match[1])] : undefined;
        setFocus(
            attribute?.definition.type === 'DICTIONARY' && attribute.definition.multiValued
                ? `attributes.${Number(match![1])}.values.0.value`
                : path,
        );
    };
    const categoryReady = model.categoryId !== null && definitionsReady;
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
                    Completeness and validation
                </Typography>
                {categoryReady && (
                    <Completeness
                        {...formCompleteness(model.attributes)}
                        expanded
                    />
                )}
                {!categoryReady && (
                    <Typography>
                        Select a category and load its definitions to calculate completeness.
                    </Typography>
                )}
                {categoryReady && required.length === 0 && isValid && (
                    <Alert severity="success">
                        All required attributes are populated and all supplied values are valid.
                    </Alert>
                )}
                {required.length > 0 && (
                    <Alert severity={model.status === 'ACTIVE' ? 'warning' : 'info'}>
                        <Stack
                            spacing={1}
                            useFlexGap
                        >
                            <Typography variant="body2">
                                Required attributes needing attention: {required.length}.
                            </Typography>
                            {model.status === 'DRAFT' && (
                                <Typography>
                                    Draft allows missing required attributes. Correct any invalid
                                    supplied values and general information before saving. Complete
                                    required attributes before activation.
                                </Typography>
                            )}
                            <Stack
                                component="ul"
                                aria-label="Required attributes needing attention"
                                spacing={0.5}
                                sx={{ listStyle: 'none', p: 0, m: 0 }}
                            >
                                {required.map((a) => (
                                    <Box
                                        component="li"
                                        key={a.definition.code}
                                    >
                                        <Link
                                            component="button"
                                            type="button"
                                            variant="body2"
                                            underline="hover"
                                            sx={{ display: 'block', p: 0, textAlign: 'left' }}
                                            onClick={() =>
                                                focus(
                                                    `attributes.${model.attributes.indexOf(a)}.values.0.value`,
                                                )
                                            }
                                        >
                                            {capitalizeFirst(a.definition.name)}:{' '}
                                            {!a.values.some(hasValue)
                                                ? 'Missing value'
                                                : a.definition.type === 'NUMBER'
                                                  ? 'Invalid number'
                                                  : 'Invalid value'}
                                        </Link>
                                    </Box>
                                ))}
                            </Stack>
                        </Stack>
                    </Alert>
                )}
                {conflict && (
                    <Alert
                        severity="error"
                        action={
                            <Button
                                disabled={disabled}
                                onClick={onReload}
                            >
                                Load latest version
                            </Button>
                        }
                    >
                        This product was modified by another user. Your unsaved values are
                        preserved. You can stay here or load the latest version.
                    </Alert>
                )}
                {error && <Alert severity="error">Server request failed: {error}</Alert>}
                {issues.length > 0 && (
                    <Alert severity="error">
                        <Stack spacing={1}>
                            <Typography>Please correct the following fields:</Typography>
                            <Button
                                sx={{ alignSelf: 'flex-start' }}
                                onClick={() => focus(issues[0].path)}
                            >
                                Go to first error
                            </Button>
                            <ul style={{ margin: 0, paddingLeft: 20 }}>
                                {issues.map((issue) => (
                                    <li key={issue.path}>
                                        <Button
                                            sx={{ textAlign: 'left' }}
                                            onClick={() => focus(issue.path)}
                                        >
                                            {issue.label}: {issue.message}
                                            {issue.type === 'server' ? ' (server validation)' : ''}
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        </Stack>
                    </Alert>
                )}
                {reason && (
                    <Typography
                        id="save-disabled-reason"
                        role="status"
                        color="text.secondary"
                    >
                        {reason}
                    </Typography>
                )}
            </Stack>
        </Paper>
    );
};
