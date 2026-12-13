export interface Page<T> {
    content: T[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}

export interface ProblemDetail {
    title?: string;
    detail?: string;
    status?: number;
    errors?: Record<string, string>;
}
