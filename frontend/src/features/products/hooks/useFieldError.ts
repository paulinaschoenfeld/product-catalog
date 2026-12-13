import { get, useFormContext, useWatch } from 'react-hook-form';
import type { FieldError, FieldPath } from 'react-hook-form';
import type { ProductFormModel } from '../types/form';
import { showFieldError } from '../utils/validation';

export const useFieldError = (path: FieldPath<ProductFormModel>) => {
    const {
        control,
        formState: { errors, touchedFields, isSubmitted },
    } = useFormContext<ProductFormModel>();
    const status = useWatch({ control, name: 'status' });
    const error = get(errors, path) as FieldError | undefined;
    return showFieldError(path, error?.type, touchedFields, isSubmitted, status)
        ? error?.message
        : undefined;
};
