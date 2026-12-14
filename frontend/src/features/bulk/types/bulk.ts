import type { ProductValueInput, ProductStatus } from '../../../types/product';

export interface ProductFilter {
    search?: string;
    categoryId?: number;
    status?: ProductStatus;
    attributeCode?: string;
    dictionaryValueId?: number;
}
export type Selection =
    | { mode: 'EXPLICIT'; eans: string[] }
    | { mode: 'FILTERED'; filter: ProductFilter; estimatedCount: number };
export interface BulkScope {
    selection: Selection;
    summary: string;
    filterKey?: string;
}
export type BulkUpdateRequest = (
    | { mode: 'EXPLICIT'; eans: string[]; filter?: never }
    | { mode: 'FILTERED'; filter: ProductFilter; eans?: never }
) & { attributeCode: string; values: ProductValueInput[] };
export interface BulkUpdateResponse {
    total: number;
    updated: number;
    skipped: number;
    failed: number;
    problems: {
        reason: 'NOT_FOUND' | 'NOT_APPLICABLE' | 'VALIDATION' | 'VERSION_CONFLICT' | 'WRITE_ERROR';
        count: number;
        examples: string[];
    }[];
}

export interface RowSelectionModel {
    type: 'include';
    ids: Set<string>;
}
