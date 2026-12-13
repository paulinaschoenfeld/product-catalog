import { get, post } from '../../api/client';
import type { AttributeDefinition } from '../../types/attribute';
import type { DictionaryValue } from '../../types/dictionary';
import type { Page } from '../../types/api';

export const createDictionaryValue = (id: number, value: string) =>
    post<DictionaryValue>(`/api/dictionaries/${id}/values`, { value });

export const fetchDictionaryAttributes = (signal?: AbortSignal) =>
    get<AttributeDefinition[]>('/api/attributes?type=DICTIONARY', signal);

export const fetchDictionaryValues = (id: number, search: string, signal?: AbortSignal) =>
    get<Page<DictionaryValue>>(
        `/api/dictionaries/${id}/values?${new URLSearchParams({ search, page: '0', size: '20' })}`,
        signal,
    );

export const fetchDictionaryValue = (id: number, valueId: number, signal?: AbortSignal) =>
    get<DictionaryValue>(`/api/dictionaries/${id}/values/${valueId}`, signal);
