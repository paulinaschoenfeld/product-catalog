import { describe, expect, it } from 'vitest';
import { changeFilters, defaults, parseParams, serializeParams } from './listParams';
import { productUrl } from '../api';

describe('product URL state', () => {
    it('uses safe defaults', () => {
        expect(parseParams(new URLSearchParams())).toMatchObject(defaults);
    });
    it('converts only the public page number, never the API page number', () => {
        expect(parseParams(new URLSearchParams('page=1')).page).toBe(0);
        const second = parseParams(new URLSearchParams('page=2'));
        expect(second.page).toBe(1);
        expect(serializeParams(second).get('page')).toBe('2');
        expect(new URL(productUrl(second), 'http://example.test').searchParams.get('page')).toBe(
            '1',
        );
        expect(parseParams(new URLSearchParams('page=0')).page).toBe(0);
    });
    it('round trips every supported parameter and literal search characters', () => {
        const state = {
            ...defaults,
            search: '0001%_! &',
            categoryId: 7,
            status: 'ACTIVE' as const,
            attributeCode: 'brand',
            dictionaryValueId: 50001,
            sort: 'updatedAt' as const,
            direction: 'desc' as const,
            page: 4,
            size: 37,
        };
        expect(parseParams(serializeParams(state))).toEqual(state);
    });
    it.each([
        'page=-1',
        'page=1.5',
        'page=2147483649',
        'size=0',
        'size=101',
        'categoryId=9007199254740992',
        'status=unknown',
        'sort=ean&direction=invalid',
    ])('sanitizes %s', (invalid) => {
        expect(parseParams(new URLSearchParams(invalid))).toMatchObject(defaults);
    });
    it('drops orphan dictionary IDs and resets pagination on filter changes', () => {
        expect(
            parseParams(new URLSearchParams('dictionaryValueId=5')).dictionaryValueId,
        ).toBeUndefined();
        expect(changeFilters({ ...defaults, page: 8, size: 50 }, { search: 'Lamp' })).toMatchObject(
            { search: 'Lamp', page: 0, size: 50 },
        );
    });
    it('never sends a half-selected dictionary filter to the backend', () => {
        const url = new URL(
            productUrl({ ...defaults, attributeCode: 'brand' }),
            'http://example.test',
        );
        expect(url.searchParams.has('attributeCode')).toBe(false);
        expect(url.searchParams.get('page')).toBe('0');
    });
});
