import { get } from '../../api/client';
import type { CategoryNode } from '../../types/category';
import type { EffectiveAttribute } from '../../types/attribute';

export const fetchCategoryAttributes = (id: number, signal?: AbortSignal) =>
    get<EffectiveAttribute[]>(`/api/categories/${id}/attributes`, signal);

export const fetchCategories = (signal?: AbortSignal) =>
    get<CategoryNode[]>('/api/categories', signal);
