import type { CategoryNode } from '../../../types/category';
import type { CategoryOption } from '../types/category-option';

export const flattenCategories = (tree: CategoryNode[]): CategoryOption[] => {
    const options: CategoryOption[] = [];
    const pending = tree.map((node) => ({ node, parent: '' })).reverse();
    while (pending.length) {
        const { node, parent } = pending.pop()!;
        const label = parent ? `${parent} / ${node.name}` : node.name;
        options.push({ id: node.id, label });
        pending.push(...node.children.map((child) => ({ node: child, parent: label })).reverse());
    }
    return options;
};
