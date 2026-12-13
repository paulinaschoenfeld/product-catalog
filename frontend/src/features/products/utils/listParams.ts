import type { ListParams } from '../types/list';

export const defaults: ListParams = {
    search: '',
    sort: 'name',
    direction: 'asc',
    page: 0,
    size: 20,
};

const integer = (value: string | null, min: number, max: number): number | undefined => {
    if (!value || !/^\d+$/.test(value)) return undefined;
    const number = Number(value);
    return Number.isSafeInteger(number) && number >= min && number <= max ? number : undefined;
};

export const parseParams = (params: URLSearchParams): ListParams => {
    const code = params.get('attributeCode')?.trim();
    const status = params.get('status');
    return {
        search: params.get('search') ?? '',
        categoryId: integer(params.get('categoryId'), 1, Number.MAX_SAFE_INTEGER),
        status: status === 'ACTIVE' || status === 'DRAFT' ? status : undefined,
        attributeCode: code && code.length <= 100 ? code : undefined,
        dictionaryValueId:
            code && code.length <= 100
                ? integer(params.get('dictionaryValueId'), 1, Number.MAX_SAFE_INTEGER)
                : undefined,
        sort: params.get('sort') === 'updatedAt' ? 'updatedAt' : 'name',
        direction: params.get('direction') === 'desc' ? 'desc' : 'asc',
        page: (integer(params.get('page'), 1, 2147483648) ?? 1) - 1,
        size: integer(params.get('size'), 1, 100) ?? 20,
    };
};

export const serializeParams = (state: ListParams): URLSearchParams => {
    const params = new URLSearchParams();
    if (state.search) params.set('search', state.search);
    if (state.categoryId !== undefined) params.set('categoryId', String(state.categoryId));
    if (state.status) params.set('status', state.status);
    if (state.attributeCode) {
        params.set('attributeCode', state.attributeCode);
        if (state.dictionaryValueId !== undefined)
            params.set('dictionaryValueId', String(state.dictionaryValueId));
    }
    params.set('sort', state.sort);
    params.set('direction', state.direction);
    params.set('page', String(state.page + 1));
    params.set('size', String(state.size));
    return params;
};

export const changeFilters = (state: ListParams, patch: Partial<ListParams>): ListParams => ({
    ...state,
    ...patch,
    page: 0,
});
