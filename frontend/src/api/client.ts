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

const request = async <T>(
    path: string,
    options: RequestInit,
    parse: (text: string) => T = JSON.parse,
): Promise<T> => {
    const response = await fetch(path, {
        ...options,
        headers: {
            Accept: 'application/json',
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        },
    });
    if (!response.ok) {
        let problem: ProblemDetail = { detail: response.statusText };
        try {
            problem = (await response.json()) as ProblemDetail;
        } catch {
            /* Proxy errors may have no JSON body. */
        }
        throw new ApiError(response.status, problem);
    }
    return parse(await response.text());
};

export const get = <T>(path: string, signal?: AbortSignal, parse?: (text: string) => T) =>
    request<T>(path, { signal }, parse);
export const post = <T>(
    path: string,
    body: unknown,
    parse?: (text: string) => T,
    serialize = JSON.stringify,
) => request<T>(path, { method: 'POST', body: serialize(body) }, parse);
export const put = <T>(
    path: string,
    body: unknown,
    parse?: (text: string) => T,
    serialize = JSON.stringify,
) => request<T>(path, { method: 'PUT', body: serialize(body) }, parse);
