import type { ProblemDetail } from '../types/api';

export class ApiError extends Error {
    constructor(
        public readonly status: number,
        public readonly problem: ProblemDetail,
    ) {
        super(problem.detail || problem.title || `Request failed (${status})`);
        this.name = 'ApiError';
    }
}

export const get = async <T>(path: string, signal?: AbortSignal): Promise<T> => {
    const response = await fetch(path, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) {
        let problem: ProblemDetail = { detail: response.statusText };
        try {
            problem = (await response.json()) as ProblemDetail;
        } catch {
            /* Proxy errors may have no JSON body. */
        }
        throw new ApiError(response.status, problem);
    }
    return response.json() as Promise<T>;
};
