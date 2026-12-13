export type ProductStatus = 'DRAFT' | 'ACTIVE'
export type AttributeType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'DICTIONARY'
export interface Page<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number }
export interface CategoryPathElement { id: number; name: string }
export interface CategoryNode extends CategoryPathElement { children: CategoryNode[] }
export interface AttributeDefinition { code: string; name: string; type: AttributeType; multiValued: boolean; dictionaryId: number | null }
export interface DictionaryValue { id: number; dictionaryId: number; value: string }
export interface ProductListItem {
  ean: string; name: string; categoryId: number; categoryPath: CategoryPathElement[]
  status: ProductStatus; updatedAt: string; requiredAttributes: number; populatedRequiredAttributes: number
}
export interface ProblemDetail { title?: string; detail?: string; status?: number; errors?: Record<string, string> }
