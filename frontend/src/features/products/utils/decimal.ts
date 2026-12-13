import type { ProductResponse } from '../../../types/product';
import { ApiError } from '../../../api/client';
export const isDecimal = (text: string) =>
    /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text);

const normalizeDecimal = (text: string) => {
    const [mantissa, exponent] = text.split(/[eE]/);
    const sign = mantissa.startsWith('-') ? '-' : '';
    const [whole, fraction] = mantissa.replace(/^[+-]/, '').split('.');
    return (
        sign +
        (whole.replace(/^0+(?=\d)/, '') || '0') +
        (fraction ? '.' + fraction : '') +
        (exponent === undefined ? '' : 'e' + exponent)
    );
};
export const parseProduct = (text: string): ProductResponse =>
    JSON.parse(text, (key: string, value: unknown, context?: { source: string }) => {
        if (key === 'numberValue' && typeof value === 'number') {
            if (!context?.source)
                throw new ApiError(0, {
                    detail: 'Please update your browser to support lossless decimal reading.',
                });
            return context.source;
        }
        return value;
    }) as ProductResponse;
export const serializeProduct = (body: unknown): string =>
    JSON.stringify(body).replace(/"numberValue":"([^"\\]*)"/g, (_, value: string) => {
        if (!isDecimal(value)) throw new Error('Invalid decimal value');
        return '"numberValue":' + normalizeDecimal(value);
    });
