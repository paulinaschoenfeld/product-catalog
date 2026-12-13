import type { CategoryPathElement } from './category';

export type ProductStatus = 'DRAFT' | 'ACTIVE';

export interface ProductListItem {
    ean: string;
    name: string;
    categoryId: number;
    categoryPath: CategoryPathElement[];
    status: ProductStatus;
    updatedAt: string;
    requiredAttributes: number;
    populatedRequiredAttributes: number;
}
