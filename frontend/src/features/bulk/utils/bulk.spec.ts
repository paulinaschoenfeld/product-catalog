import { expect, it } from 'vitest';
import { createBulkResolver } from './bulk';
import { emptyForm } from '../../products/utils/form';
import type { ProductFormModel } from '../../products/types/form';

const validate = (model: ProductFormModel) =>
    createBulkResolver({ current: [] })(model, undefined, {
        fields: {},
        shouldUseNativeValidation: false,
    });
const model = (values: string[], multiValued = true): ProductFormModel => ({
    ...emptyForm(),
    attributes: [
        {
            definition: {
                code: 'note',
                name: 'Note',
                type: 'TEXT',
                multiValued,
                required: false,
                dictionaryId: null,
            },
            values: values.map((value) => ({ value, dictionary: null })),
        },
    ],
});
it('rejects empty replacement arrays and more than 1000 values', async () => {
    expect((await validate(model([]))).errors).not.toEqual({});
    expect((await validate(model(Array.from({ length: 1001 }, () => 'Value')))).errors).not.toEqual(
        {},
    );
    expect((await validate(model(Array.from({ length: 1000 }, () => 'Value')))).errors).toEqual({});
});
it('rejects multiple replacements for a single-valued definition', async () => {
    expect((await validate(model(['One', 'Two'], false))).errors).not.toEqual({});
});
it('does not validate product identity or completeness as part of the replacement', async () => {
    expect((await validate(model(['Valid']))).errors).toEqual({});
});
