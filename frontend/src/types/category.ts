export interface CategoryPathElement {
    id: number;
    name: string;
}

export interface CategoryNode extends CategoryPathElement {
    children: CategoryNode[];
}
