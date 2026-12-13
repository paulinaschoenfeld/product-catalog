import { get } from '../../api/client'
import type { Page, ProductListItem } from '../../api/contracts'
import { productUrl, type ListParams } from './listParams'

export const fetchProducts = (params: ListParams, signal?: AbortSignal) =>
  get<Page<ProductListItem>>(productUrl(params), signal)
