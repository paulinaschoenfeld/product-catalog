import type { ProductStatus } from '../../../types/product';
/** Internal page is zero-based. Only public URL serialization adds one. */
export interface ListParams {
    search: string;
    categoryId?: number;
    status?: ProductStatus;
    attributeCode?: string;
    dictionaryValueId?: number;
    sort: 'name' | 'updatedAt';
    direction: 'asc' | 'desc';
    page: number;
    size: number;
}
