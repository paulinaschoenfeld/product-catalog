import type { EffectiveAttribute } from '../../../types/attribute';
import type { DictionaryValue } from '../../../types/dictionary';
import type { ProductStatus } from '../../../types/product';
export interface FormValue {
    value: string;
    dictionary: DictionaryValue | null;
}
export interface FormAttribute {
    definition: EffectiveAttribute;
    values: FormValue[];
}
export interface ProductFormModel {
    ean: string;
    name: string;
    categoryId: number | null;
    status: ProductStatus;
    version: number;
    attributes: FormAttribute[];
}
