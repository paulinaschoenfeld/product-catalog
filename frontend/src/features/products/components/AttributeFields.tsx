import { Controller, useFieldArray, useFormContext } from 'react-hook-form';
import { Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { ProductFormModel } from '../types/form';
import { emptyValue } from '../utils/form';
import { DictionaryValueEditor } from '../../dictionaries/components/DictionaryValueEditor';

export const AttributeFields = ({
    index,
    disabled = false,
}: {
    index: number;
    disabled?: boolean;
}) => {
    const { control, getValues, setValue } = useFormContext<ProductFormModel>();
    const definition = getValues(`attributes.${index}.definition`);
    const { fields, append, remove } = useFieldArray({
        control,
        name: `attributes.${index}.values`,
    });
    const label = definition.name + (definition.required ? ' *' : '');
    return (
        <Stack spacing={2}>
            <Typography variant="subtitle2">
                {label}
                {definition.multiValued ? ' · Multiple values allowed' : ''}
            </Typography>
            {fields.map((item, valueIndex) => (
                <Stack
                    key={item.id}
                    spacing={1}
                >
                    <Controller
                        control={control}
                        name={`attributes.${index}.values.${valueIndex}.value`}
                        render={({ field, fieldState }) =>
                            definition.type === 'DICTIONARY' ? (
                                <Controller
                                    control={control}
                                    name={`attributes.${index}.values.${valueIndex}.dictionary`}
                                    render={({ field: dictionary }) => (
                                        <DictionaryValueEditor
                                            disabled={disabled}
                                            dictionaryId={definition.dictionaryId!}
                                            value={dictionary.value}
                                            onChange={dictionary.onChange}
                                            label={label}
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            ) : definition.type === 'BOOLEAN' ? (
                                <TextField
                                    disabled={disabled}
                                    {...field}
                                    select
                                    label={label}
                                    error={!!fieldState.error}
                                    helperText={fieldState.error?.message}
                                >
                                    <MenuItem value="">Not set</MenuItem>
                                    <MenuItem value="true">Yes</MenuItem>
                                    <MenuItem value="false">No</MenuItem>
                                </TextField>
                            ) : (
                                <TextField
                                    disabled={disabled}
                                    {...field}
                                    label={label}
                                    error={!!fieldState.error}
                                    helperText={fieldState.error?.message}
                                    slotProps={{
                                        htmlInput: {
                                            inputMode:
                                                definition.type === 'NUMBER' ? 'decimal' : 'text',
                                        },
                                    }}
                                />
                            )
                        }
                    />
                    {definition.multiValued && (
                        <Button
                            sx={{ alignSelf: 'flex-end' }}
                            onClick={() => {
                                if (fields.length === 1)
                                    setValue(`attributes.${index}.values.0`, emptyValue(), {
                                        shouldDirty: true,
                                    });
                                else remove(valueIndex);
                            }}
                            aria-label={`Remove ${definition.name} value ${valueIndex + 1}`}
                        >
                            Remove value
                        </Button>
                    )}
                </Stack>
            ))}
            {definition.multiValued && (
                <Button
                    sx={{ alignSelf: 'flex-start' }}
                    onClick={() => append(emptyValue())}
                >
                    Add {definition.name} value
                </Button>
            )}
        </Stack>
    );
};
