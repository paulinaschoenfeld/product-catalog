import { get } from '../../api/client';
import type { CategoryNode } from '../../types/category';

export const fetchCategories = (signal?: AbortSignal) =>
    get<CategoryNode[]>('/api/categories', signal);
