import { get } from '../../api/client'
import type { AttributeDefinition, DictionaryValue, Page } from '../../api/contracts'

export const fetchDictionaryAttributes = (signal?: AbortSignal) =>
  get<AttributeDefinition[]>('/api/attributes?type=DICTIONARY', signal)
export const fetchDictionaryValues = (id: number, search: string, signal?: AbortSignal) =>
  get<Page<DictionaryValue>>(`/api/dictionaries/${id}/values?${new URLSearchParams({ search, page: '0', size: '20' })}`, signal)
export const fetchDictionaryValue = (id: number, valueId: number, signal?: AbortSignal) =>
  get<DictionaryValue>(`/api/dictionaries/${id}/values/${valueId}`, signal)
