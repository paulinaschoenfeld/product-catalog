import { Controller, useFormContext } from 'react-hook-form';
import { MenuItem, TextField } from '@mui/material';
import type { ProductFormModel } from '../types/form';
import type { EffectiveAttribute } from '../../../types/attribute';
import { DictionaryValueEditor } from '../../dictionaries/components/DictionaryValueEditor';
import { useFieldError } from '../hooks/useFieldError';

export const AttributeValueField = ({
    index,
    valueIndex,
    definition,
    disabled,
    id,
    labelId,
}: {
    index: number;
    valueIndex: number;
    definition: EffectiveAttribute;
    disabled: boolean;
    id: string;
    labelId: string;
}) => {
    const { control } = useFormContext<ProductFormModel>();
    const path = `attributes.${index}.values.${valueIndex}.value` as const;
    const error = useFieldError(path);
    return (
        <Controller
            control={control}
            name={path}
            render={({ field: { ref, ...field } }) =>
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
                                onBlur={() => {
                                    field.onBlur();
                                    dictionary.onBlur();
                                }}
                                inputRef={ref}
                                inputId={id}
                                labelId={labelId}
                                label={definition.name}
                                error={error}
                            />
                        )}
                    />
                ) : definition.type === 'BOOLEAN' ? (
                    <TextField
                        {...field}
                        inputRef={ref}
                        id={id}
                        disabled={disabled}
                        select
                        error={!!error}
                        helperText={error}
                        slotProps={{
                            select: { labelId },
                            htmlInput: { 'aria-labelledby': labelId },
                        }}
                        fullWidth
                    >
                        <MenuItem value="">Not set</MenuItem>
                        <MenuItem value="true">Yes</MenuItem>
                        <MenuItem value="false">No</MenuItem>
                    </TextField>
                ) : (
                    <TextField
                        {...field}
                        inputRef={ref}
                        id={id}
                        disabled={disabled}
                        error={!!error}
                        helperText={error}
                        slotProps={{
                            htmlInput: {
                                'aria-labelledby': labelId,
                                inputMode: definition.type === 'NUMBER' ? 'decimal' : 'text',
                            },
                        }}
                        fullWidth
                    />
                )
            }
        />
    );
};
