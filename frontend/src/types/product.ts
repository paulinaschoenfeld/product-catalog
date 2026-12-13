import type { CategoryPathElement } from './category';

export type ProductStatus = 'DRAFT' | 'ACTIVE';

export interface ProductValueInput {
    attributeCode: string;
    textValue?: string | null;
    // Decimal tokens stay lossless in memory and are serialized as JSON numbers.
    numberValue?: string | null;
    booleanValue?: boolean | null;
    dictionaryValueId?: number | null;
}
export interface ProductValueResponse extends ProductValueInput {
    dictionaryValueLabel: string | null;
}
export interface ProductResponse extends ProductListItem {
    version: number;
    attributes: ProductValueResponse[];
}
export interface CreateProductRequest {
    ean: string;
    name: string;
    categoryId: number;
    status: ProductStatus;
    attributes: ProductValueInput[];
}
export interface UpdateProductRequest extends Omit<CreateProductRequest, 'ean'> {
    version: number;
}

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
