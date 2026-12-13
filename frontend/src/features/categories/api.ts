import { get } from '../../api/client'
import type { CategoryNode } from '../../api/contracts'

export const fetchCategories = (signal?: AbortSignal) => get<CategoryNode[]>('/api/categories', signal)
export interface CategoryOption { id: number; label: string }
export function flattenCategories(tree: CategoryNode[]): CategoryOption[] {
  const options: CategoryOption[] = []
  const pending = tree.map(node => ({ node, parent: '' })).reverse()
  while (pending.length) {
    const { node, parent } = pending.pop()!
    const label = parent ? `${parent} / ${node.name}` : node.name
    options.push({ id: node.id, label })
    pending.push(...node.children.map(child => ({ node: child, parent: label })).reverse())
  }
  return options
}
