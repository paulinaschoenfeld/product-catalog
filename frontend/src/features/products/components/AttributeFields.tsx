import { capitalizeFirst } from '../../../shared/utils/presentation';
import { Controller, useWatch } from 'react-hook-form';
import { formIssues } from '../utils/validation';
import { DictionaryValueEditor } from '../../dictionaries/components/DictionaryValueEditor';
import { useFieldError } from '../hooks/useFieldError';
import { useId } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { Box, Button, Stack, Typography } from '@mui/material';
import type { ProductFormModel } from '../types/form';
import { emptyValue } from '../utils/form';
import { AttributeValueField } from './AttributeValueField';

const typeNames = { TEXT: 'Text', NUMBER: 'Number', BOOLEAN: 'Boolean', DICTIONARY: 'Dictionary' };
export const AttributeFields = ({
    index,
    disabled = false,
}: {
    index: number;
    disabled?: boolean;
}) => {
    const {
        control,
        getValues,
        trigger,
        formState: { errors },
    } = useFormContext<ProductFormModel>();
    const definition = getValues(`attributes.${index}.definition`);
    const { fields, append, remove, replace } = useFieldArray({
        control,
        name: `attributes.${index}.values`,
    });
    const labelId = useId();
    const values = useWatch({ control, name: `attributes.${index}.values` });
    const error = useFieldError(`attributes.${index}.values.0.value`);
    const dictionaryMultiple = definition.type === 'DICTIONARY' && definition.multiValued;
    return (
        <Stack spacing={1}>
            <Box>
                <Typography
                    component="label"
                    variant="subtitle2"
                    id={labelId}
                    htmlFor={labelId + '-' + fields[0]?.id}
                >
                    {capitalizeFirst(definition.name)}
                    {definition.required ? ' *' : ''}
                </Typography>
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block' }}
                >
                    {typeNames[definition.type]}
                    {definition.multiValued ? ' | Multiple values allowed' : ''}
                </Typography>
            </Box>
            {dictionaryMultiple ? (
                <Controller
                    control={control}
                    name={`attributes.${index}.values.0.value`}
                    render={({ field }) => (
                        <DictionaryValueEditor
                            dictionaryId={definition.dictionaryId!}
                            value={null}
                            selectedValues={values.flatMap((v) =>
                                v.dictionary ? [v.dictionary] : [],
                            )}
                            onValuesChange={(items) => {
                                replace(
                                    items.length
                                        ? items.map((dictionary) => ({ value: '', dictionary }))
                                        : [emptyValue()],
                                );
                                void trigger('attributes');
                            }}
                            onChange={() => undefined}
                            onBlur={field.onBlur}
                            inputRef={field.ref}
                            inputId={labelId + '-' + fields[0]?.id}
                            labelId={labelId}
                            label={capitalizeFirst(definition.name)}
                            error={
                                error ??
                                formIssues(errors, getValues()).find(
                                    (issue) =>
                                        issue.type === 'server' &&
                                        issue.path.startsWith(`attributes.${index}.values.`),
                                )?.message
                            }
                            disabled={disabled}
                        />
                    )}
                />
            ) : (
                fields.map((item, valueIndex) => (
                    <Stack
                        key={item.id}
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'flex-start' }}
                    >
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <AttributeValueField
                                index={index}
                                valueIndex={valueIndex}
                                definition={definition}
                                disabled={disabled}
                                id={labelId + '-' + item.id}
                                labelId={labelId}
                            />
                        </Box>
                        {definition.multiValued && fields.length > 1 && (
                            <Button
                                disabled={disabled}
                                size="small"
                                onClick={() => {
                                    remove(valueIndex);
                                    void trigger('attributes');
                                }}
                                aria-label={
                                    'Remove ' +
                                    capitalizeFirst(definition.name) +
                                    ' value ' +
                                    (valueIndex + 1)
                                }
                            >
                                Remove
                            </Button>
                        )}
                    </Stack>
                ))
            )}
            {definition.multiValued && !dictionaryMultiple && (
                <Button
                    disabled={disabled}
                    size="small"
                    sx={{ alignSelf: 'flex-start' }}
                    onClick={() => {
                        append(emptyValue(), { shouldFocus: false });
                        void trigger('attributes');
                    }}
                >
                    Add another value
                </Button>
            )}
        </Stack>
    );
};
