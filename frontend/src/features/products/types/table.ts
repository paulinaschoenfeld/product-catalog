export interface TablePaginationModel {
    page: number;
    pageSize: number;
}

export type TableSortModel = {
    field: string;
    sort: 'asc' | 'desc';
}[];
