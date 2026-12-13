import { set } from 'react-hook-form';
import type { ListParams } from '../../products/types/list';
import type { ProductFilter, Selection, BulkUpdateResponse } from '../types/bulk';
import type { ProductFormModel } from '../../products/types/form';
import { emptyForm, toPayload, validValue, valueMessages } from '../../products/utils/form';
import { createProductResolver } from '../../products/utils/validation';
import type { ServerIssue } from '../../products/utils/validation';

export const actualFilter = (state: ListParams): ProductFilter => ({
    ...(state.search ? { search: state.search } : {}),
    ...(state.categoryId !== undefined ? { categoryId: state.categoryId } : {}),
    ...(state.status ? { status: state.status } : {}),
    ...(state.attributeCode && state.dictionaryValueId !== undefined
        ? { attributeCode: state.attributeCode, dictionaryValueId: state.dictionaryValueId }
        : {}),
});
export const selectionCount = (selection: Selection) =>
    selection.mode === 'EXPLICIT' ? selection.eans.length : selection.estimatedCount;
export const replacement = (model: ProductFormModel) => {
    const payload = toPayload(model);
    return { values: payload.create.attributes, paths: payload.paths };
};
export const createBulkResolver = (server: { current: ServerIssue[] }) => {
    const shared = createProductResolver(server);
    return (async (model, context, options) => {
        // Reuse typed rules and persistent server errors without product completeness.
        const base = {
            ...emptyForm(),
            ean: '0',
            name: 'Bulk',
            categoryId: 1,
            attributes: model.attributes,
        };
        const result = await shared(base, context, options);
        const errors = result.errors;
        const attribute = model.attributes[0];
        if (!attribute)
            set(errors, 'attributes.root', { type: 'validate', message: 'Select an attribute.' });
        else {
            attribute.values.forEach((value, index) => {
                if (!validValue(attribute, value))
                    set(errors, 'attributes.0.values.' + index + '.value', {
                        type: 'validate',
                        message: valueMessages[attribute.definition.type],
                    });
            });
            if (
                !attribute.values.length ||
                attribute.values.length > 1000 ||
                (!attribute.definition.multiValued && attribute.values.length > 1)
            )
                set(errors, 'attributes.0.values.0.value', {
                    type: 'validate',
                    message: 'Use 1 to 1000 values (one for a single-valued attribute).',
                });
        }
        return Object.keys(errors).length ? { values: {}, errors } : { values: model, errors: {} };
    }) satisfies ReturnType<typeof createProductResolver>;
};
export const resultMessage = (result: BulkUpdateResponse) =>
    result.total === 0
        ? 'No products matched the selection.'
        : result.updated === 0
          ? 'No products were updated.'
          : result.skipped || result.failed
            ? 'Bulk update completed with partial success.'
            : 'All selected products were updated.';
export const resultSeverity = (result: BulkUpdateResponse) =>
    result.updated === 0
        ? result.failed > 0
            ? 'error'
            : 'warning'
        : result.skipped || result.failed
          ? 'warning'
          : 'success';

export const filterSummary = (filter: ProductFilter) =>
    [
        filter.search ? 'Search: ' + filter.search : '',
        filter.categoryId !== undefined
            ? 'Category #' + filter.categoryId + ' (including descendants)'
            : '',
        filter.status ? 'Status: ' + filter.status : '',
        filter.attributeCode
            ? 'Dictionary filter: ' + filter.attributeCode + ', value #' + filter.dictionaryValueId
            : '',
    ]
        .filter(Boolean)
        .join('; ') || 'No active filters - entire catalog.';
