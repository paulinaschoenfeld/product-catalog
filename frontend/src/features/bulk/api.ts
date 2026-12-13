import { get, post } from '../../api/client';
import type { AttributeDefinition } from '../../types/attribute';
import type { BulkUpdateRequest, BulkUpdateResponse } from './types/bulk';
import { serializeProduct } from '../products/utils/decimal';

export const fetchAttributes = (signal?: AbortSignal) =>
    get<AttributeDefinition[]>('/api/attributes', signal);
export const bulkUpdate = (request: BulkUpdateRequest) =>
    post<BulkUpdateResponse>('/api/products/bulk-update', request, undefined, serializeProduct);
