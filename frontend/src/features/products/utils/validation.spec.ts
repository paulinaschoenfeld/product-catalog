import { get } from 'react-hook-form';
import { expect, it } from 'vitest';
import type { ResolverOptions } from 'react-hook-form';
import type { ProductFormModel } from '../types/form';
import { createProductResolver, formIssues, serverIssue } from './validation';
import { changeAttributes, emptyForm, validateForm } from './form';

const options: ResolverOptions<ProductFormModel> = { fields: {}, shouldUseNativeValidation: false };
it('retains server errors across category reordering and removal of another repeated row', async () => {
    const form: ProductFormModel = {
        ...emptyForm(),
        ean: '0001',
        name: 'Valid',
        categoryId: 1,
        attributes: changeAttributes(
            [],
            [
                {
                    code: 'a',
                    name: 'A',
                    type: 'TEXT',
                    required: false,
                    multiValued: true,
                    dictionaryId: null,
                },
                {
                    code: 'b',
                    name: 'B',
                    type: 'TEXT',
                    required: false,
                    multiValued: true,
                    dictionaryId: null,
                },
            ],
        ),
    };
    form.attributes[1].values = [
        { value: 'Other', dictionary: null },
        { value: 'Rejected', dictionary: null },
    ];
    const server = {
        current: [serverIssue('attributes.1.values.1.value', 'Rejected by server', form)],
    };
    const resolver = createProductResolver(server);
    form.attributes = [form.attributes[1]];
    form.attributes[0].values.shift();
    const result = await resolver(form, undefined, options);
    expect(get(result.errors, 'attributes.0.values.0.value.message')).toBe('Rejected by server');
    expect(formIssues(result.errors, form)[0].label).toBe('B (value 1)');
    form.attributes[0].values[0].value = 'Corrected';
    expect((await resolver(form, undefined, options)).errors).toEqual({});
});
it('keeps the numeric validation message when an invalid number is required for activation', () => {
    const form = {
        ...emptyForm(),
        ean: '1',
        name: 'Valid',
        categoryId: 1,
        attributes: changeAttributes(
            [],
            [
                {
                    code: 'n',
                    name: 'Number',
                    type: 'NUMBER',
                    required: true,
                    multiValued: false,
                    dictionaryId: null,
                },
            ],
        ),
    };
    form.status = 'ACTIVE';
    form.attributes[0].values[0].value = 'wrong';
    expect(validateForm(form)['attributes.0.values.0.value']).toBe(
        'Enter a valid number, for example 12.5.',
    );
});
