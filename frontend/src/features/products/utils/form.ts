import type { AttributeType, EffectiveAttribute } from '../../../types/attribute';
import type {
    CreateProductRequest,
    ProductResponse,
    ProductValueInput,
    UpdateProductRequest,
} from '../../../types/product';
import type { FormAttribute, FormValue, ProductFormModel } from '../types/form';
import { isDecimal } from './decimal';

export const valueMessages: Record<AttributeType, string> = {
    TEXT: 'Enter a nonblank text value.',
    NUMBER: 'Enter a valid number, for example 12.5.',
    BOOLEAN: 'Select Yes or No.',
    DICTIONARY: 'Select a value from the dictionary.',
};
export const emptyValue = (): FormValue => ({ value: '', dictionary: null });
export const emptyForm = (): ProductFormModel => ({
    ean: '',
    name: '',
    categoryId: null,
    status: 'DRAFT',
    version: 0,
    attributes: [],
});
export const hasValue = (value: FormValue) => value.value !== '' || value.dictionary !== null;
export const validValue = (attribute: FormAttribute, value: FormValue) => {
    switch (attribute.definition.type) {
        case 'TEXT':
            return value.value.trim().length > 0;
        case 'NUMBER':
            return isDecimal(value.value);
        case 'BOOLEAN':
            return value.value === 'true' || value.value === 'false';
        case 'DICTIONARY':
            return (
                value.dictionary !== null &&
                value.dictionary.dictionaryId === attribute.definition.dictionaryId
            );
    }
};
export const changeAttributes = (
    current: FormAttribute[],
    definitions: EffectiveAttribute[],
): FormAttribute[] =>
    definitions.map((definition) => ({
        definition,
        values: current.find((a) => a.definition.code === definition.code)?.values ?? [
            emptyValue(),
        ],
    }));
export const lostAttributes = (current: FormAttribute[], definitions: EffectiveAttribute[]) =>
    current.filter(
        (a) => !definitions.some((d) => d.code === a.definition.code) && a.values.some(hasValue),
    );
export const fromProduct = (
    product: ProductResponse,
    definitions: EffectiveAttribute[],
): ProductFormModel => ({
    ean: product.ean,
    name: product.name,
    categoryId: product.categoryId,
    status: product.status,
    version: product.version,
    attributes: definitions.map((definition) => {
        const values = product.attributes
            .filter((a) => a.attributeCode === definition.code)
            .map((a) => ({
                value:
                    a.textValue ??
                    a.numberValue ??
                    (a.booleanValue == null ? '' : String(a.booleanValue)),
                dictionary:
                    a.dictionaryValueId == null || definition.dictionaryId == null
                        ? null
                        : {
                              id: a.dictionaryValueId,
                              dictionaryId: definition.dictionaryId,
                              value: a.dictionaryValueLabel ?? 'Value #' + a.dictionaryValueId,
                          },
            }));
        return { definition, values: values.length ? values : [emptyValue()] };
    }),
});
export const missingRequired = (attributes: FormAttribute[]) =>
    attributes.filter((a) => a.definition.required && !a.values.some((v) => validValue(a, v)));
export const formCompleteness = (attributes: FormAttribute[]) => {
    const required = attributes.filter((a) => a.definition.required);
    return {
        required: required.length,
        populated: required.length - missingRequired(attributes).length,
    };
};
export const validateForm = (form: ProductFormModel): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!/^[0-9]{1,13}$/.test(form.ean)) errors.ean = 'Use 1 to 13 ASCII digits.';
    if (!form.name.trim() || form.name.length > 255)
        errors.name = 'Enter a nonblank name of at most 255 characters.';
    if (form.categoryId === null) errors.categoryId = 'Select a category.';
    form.attributes.forEach((a, i) => {
        a.values.forEach((v, j) => {
            if (hasValue(v) && !validValue(a, v))
                errors['attributes.' + i + '.values.' + j + '.value'] =
                    valueMessages[a.definition.type];
        });
        if (
            form.status === 'ACTIVE' &&
            a.definition.required &&
            !a.values.some((v) => validValue(a, v))
        )
            errors['attributes.' + i + '.values.0.value'] ??=
                valueMessages[a.definition.type] + ' Required to activate this product.';
    });
    return errors;
};
export const toPayload = (form: ProductFormModel) => {
    const paths: string[] = [];
    const attributes: ProductValueInput[] = [];
    form.attributes.forEach((a, i) =>
        a.values.forEach((v, j) => {
            if (!hasValue(v)) return;
            paths.push('attributes.' + i + '.values.' + j + '.value');
            const input: ProductValueInput = { attributeCode: a.definition.code };
            switch (a.definition.type) {
                case 'TEXT':
                    input.textValue = v.value;
                    break;
                case 'NUMBER':
                    input.numberValue = v.value;
                    break;
                case 'BOOLEAN':
                    input.booleanValue = v.value === 'true';
                    break;
                case 'DICTIONARY':
                    input.dictionaryValueId = v.dictionary!.id;
                    break;
            }
            attributes.push(input);
        }),
    );
    const common = {
        name: form.name,
        categoryId: form.categoryId!,
        status: form.status,
        attributes,
    };
    const create: CreateProductRequest = { ...common, ean: form.ean };
    const update: UpdateProductRequest = { ...common, version: form.version };
    return { create, update, paths };
};
export const backendErrorPath = (
    key: string,
    form: ProductFormModel,
    paths: string[],
): string | null => {
    if (['name', 'ean', 'categoryId', 'status', 'version'].includes(key)) return key;
    const indexed = /^attributes\[(\d+)\](?:\..*)?$/.exec(key);
    if (indexed) return paths[Number(indexed[1])] ?? null;
    if (key.startsWith('attributes.')) {
        const index = form.attributes.findIndex((a) => a.definition.code === key.slice(11));
        if (index >= 0) return 'attributes.' + index + '.values.0.value';
    }
    return null;
};
export const safeReturnUrl = (value: unknown) => {
    if (typeof value !== 'string' || /[\\\r\n]/.test(value)) return '/products';
    try {
        const url = new URL(value, 'https://catalog.invalid');
        return url.origin === 'https://catalog.invalid' && url.pathname === '/products'
            ? url.pathname + url.search
            : '/products';
    } catch {
        return '/products';
    }
};
