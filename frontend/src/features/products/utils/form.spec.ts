import { expect, it } from 'vitest';
import type { EffectiveAttribute } from '../../../types/attribute';
import {
    backendErrorPath,
    changeAttributes,
    emptyForm,
    formCompleteness,
    fromProduct,
    lostAttributes,
    safeReturnUrl,
    toPayload,
    validateForm,
} from './form';
import { isDecimal, parseProduct, serializeProduct } from './decimal';

const definition = (
    code: string,
    type: EffectiveAttribute['type'] = 'TEXT',
    multiValued = false,
): EffectiveAttribute => ({
    code,
    name: code,
    type,
    multiValued,
    required: true,
    dictionaryId: type === 'DICTIONARY' ? 1 : null,
});
const model = () => ({
    ...emptyForm(),
    ean: '0001',
    name: 'Product',
    categoryId: 1,
    attributes: changeAttributes([], [definition('title')]),
});
it.each([
    ['+001.50', '1.50'],
    ['.25', '0.25'],
    ['-000.50e+2', '-0.50e+2'],
    ['1.', '1'],
])('serializes decimal %s without number conversion', (input, token) =>
    expect(serializeProduct({ numberValue: input })).toBe('{"numberValue":' + token + '}'),
);
it('allows incomplete drafts and rejects incomplete active products', () => {
    const form = model();
    expect(validateForm(form)).toEqual({});
    form.status = 'ACTIVE';
    expect(validateForm(form)).toHaveProperty('attributes.0.values.0.value');
});
it('counts zero required attributes as complete', () =>
    expect(formCompleteness([])).toEqual({ required: 0, populated: 0 }));
it('maps all typed values, preserves version and leading zeros, and sends a full replacement', () => {
    const product = parseProduct(
        '{"ean":"0001","name":"Product","categoryId":1,"version":7,"status":"ACTIVE","attributes":[{"attributeCode":"text","textValue":"One"},{"attributeCode":"text","textValue":"Two"},{"attributeCode":"number","numberValue":12345678901234567890.123456789},{"attributeCode":"boolean","booleanValue":false},{"attributeCode":"dictionary","dictionaryValueId":9,"dictionaryValueLabel":"Brand"}]}',
    );
    const defs = [
        definition('text', 'TEXT', true),
        definition('number', 'NUMBER'),
        definition('boolean', 'BOOLEAN'),
        definition('dictionary', 'DICTIONARY'),
    ];
    const form = fromProduct(product, defs);
    const payload = toPayload(form);
    expect(payload.create.ean).toBe('0001');
    expect(payload.update.version).toBe(7);
    expect(payload.update).not.toHaveProperty('ean');
    expect(payload.update.attributes).toHaveLength(5);
    expect(payload.update.attributes[3]).toEqual({ attributeCode: 'boolean', booleanValue: false });
    expect(payload.update.attributes[4]).toEqual({
        attributeCode: 'dictionary',
        dictionaryValueId: 9,
    });
    expect(serializeProduct(payload.update)).toContain(
        '"numberValue":12345678901234567890.123456789',
    );
    expect(formCompleteness(form.attributes)).toEqual({ populated: 4, required: 4 });
    expect(validateForm(form)).toEqual({});
    form.attributes[1].values[0].value = '0';
    expect(formCompleteness(form.attributes).populated).toBe(4);
});
it('omits empty placeholders but reports whitespace-only supplied text', () => {
    const form = model();
    expect(toPayload(form).create.attributes).toEqual([]);
    form.attributes[0].values[0].value = '  ';
    expect(Object.keys(validateForm(form))).toHaveLength(1);
});
it.each(['NaN', 'Infinity', '1,2', '1foo', ' ', '--2'])('rejects invalid numbers %s', (value) =>
    expect(isDecimal(value)).toBe(false),
);
it('reconciles categories using current values and never restores deleted values', () => {
    const current = changeAttributes([], [definition('keep'), definition('lose')]);
    current[0].values[0].value = 'Edited';
    current[1].values[0].value = 'Lost';
    expect(lostAttributes(current, [definition('keep')]).map((a) => a.definition.name)).toEqual([
        'lose',
    ]);
    const changed = changeAttributes(current, [definition('keep'), definition('new')]);
    expect(changed[0].values[0].value).toBe('Edited');
    expect(changeAttributes(changed, [definition('lose')])[0].values[0].value).toBe('');
});
it('maps backend indices using the actual payload, including omitted placeholders', () => {
    const form = model();
    form.attributes[0].values.push({ value: 'Present', dictionary: null });
    const payload = toPayload(form);
    expect(backendErrorPath('attributes[0].attributeCode', form, payload.paths)).toBe(
        'attributes.0.values.1.value',
    );
    expect(backendErrorPath('attributes.title', form, payload.paths)).toBe(
        'attributes.0.values.0.value',
    );
    expect(backendErrorPath('unexpected', form, payload.paths)).toBeNull();
});
it.each([
    'https://evil.test/products',
    '//evil.test/products',
    '/products/new',
    '/\\evil.test',
    'http://[invalid',
])('rejects unsafe return URLs %s', (value) => expect(safeReturnUrl(value)).toBe('/products'));
it('preserves list query parameters on return', () =>
    expect(safeReturnUrl('/products?page=3&search=Lamp')).toBe('/products?page=3&search=Lamp'));
