import { useCallback, useEffect, useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { TablePaginationModel, TableSortModel } from '../types/table';
import { changeFilters, defaults, parseParams, serializeParams } from '../utils/listParams';
import type { ListParams } from '../types/list';

export const useProductListParams = () => {
    const [params, setParams] = useSearchParams();
    const { key: navigationKey } = useLocation();
    const state = useMemo(() => parseParams(params), [params]);
    const canonical = serializeParams(state).toString();

    useEffect(() => {
        if (params.toString() !== canonical) setParams(canonical, { replace: true });
    }, [params, canonical, setParams]);

    const change = useCallback(
        (patch: Partial<ListParams>) => {
            if (
                Object.entries(patch).every(
                    ([key, value]) => state[key as keyof ListParams] === value,
                )
            )
                return;
            setParams(serializeParams(changeFilters(state, patch)));
        },
        [state, setParams],
    );

    const paginationModel = useMemo<TablePaginationModel>(
        () => ({
            page: state.page,
            pageSize: state.size,
        }),
        [state.page, state.size],
    );

    const sortModel = useMemo<TableSortModel>(
        () => [
            {
                field: state.sort,
                sort: state.direction,
            },
        ],
        [state.sort, state.direction],
    );

    const changePagination = useCallback(
        (model: TablePaginationModel) => {
            if (model.page === state.page && model.pageSize === state.size) return;
            setParams(
                serializeParams({
                    ...state,
                    page: model.pageSize !== state.size ? 0 : model.page,
                    size: model.pageSize,
                }),
            );
        },
        [state, setParams],
    );

    const changeSort = useCallback(
        (model: TableSortModel) => {
            const sort = model[0]?.field === 'updatedAt' ? 'updatedAt' : 'name';
            const direction = model[0]?.sort === 'desc' ? 'desc' : 'asc';
            if (sort === state.sort && direction === state.direction) return;
            change({ sort, direction });
        },
        [state.sort, state.direction, change],
    );

    const clear = useCallback(() => {
        setParams(
            serializeParams({
                ...defaults,
                sort: state.sort,
                direction: state.direction,
                size: state.size,
            }),
        );
    }, [state.sort, state.direction, state.size, setParams]);

    const commitSearch = useCallback((search: string) => change({ search }), [change]);

    return {
        state,
        canonical,
        navigationKey,
        change,
        clear,
        commitSearch,
        paginationModel,
        sortModel,
        changePagination,
        changeSort,
    };
};
