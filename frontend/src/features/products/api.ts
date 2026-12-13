import { get, post, put } from '../../api/client';
import type {
    CreateProductRequest,
    UpdateProductRequest,
    ProductResponse,
} from '../../types/product';
import { parseProduct, serializeProduct } from './utils/decimal';

export const fetchProduct = (ean: string, signal?: AbortSignal) =>
    get<ProductResponse>(`/api/products/${encodeURIComponent(ean)}`, signal, parseProduct);
export const createProduct = (body: CreateProductRequest) =>
    post<ProductResponse>('/api/products', body, parseProduct, serializeProduct);
export const updateProduct = (ean: string, body: UpdateProductRequest) =>
    put<ProductResponse>(
        `/api/products/${encodeURIComponent(ean)}`,
        body,
        parseProduct,
        serializeProduct,
    );
import type { Page } from '../../types/api';
import type { ProductListItem } from '../../types/product';
import type { ListParams } from './types/list';

export const productUrl = (state: ListParams): string => {
    // HTTP pagination is independent of the public, one-based URL representation.
    const params = new URLSearchParams({
        sort: state.sort,
        direction: state.direction,
        page: String(state.page),
        size: String(state.size),
    });
    if (state.search) params.set('search', state.search);
    if (state.categoryId !== undefined) params.set('categoryId', String(state.categoryId));
    if (state.status) params.set('status', state.status);
    if (state.attributeCode && state.dictionaryValueId !== undefined) {
        params.set('attributeCode', state.attributeCode);
        params.set('dictionaryValueId', String(state.dictionaryValueId));
    }
    return `/api/products?${params}`;
};

export const fetchProducts = (params: ListParams, signal?: AbortSignal) =>
    get<Page<ProductListItem>>(productUrl(params), signal);
