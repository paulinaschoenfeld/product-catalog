import { useMemo, useState } from 'react';
import type { RowSelectionModel } from '../types/bulk';
import type { ListParams } from '../../products/types/list';
import type { Selection } from '../types/bulk';
import { actualFilter, selectionCount } from '../utils/bulk';

const empty = (): Selection => ({ mode: 'EXPLICIT', eans: [] });
export const useBulkSelection = (params: ListParams, visibleEans: string[], ready: boolean) => {
    const filterKey = JSON.stringify(actualFilter(params));
    const [state, setState] = useState({ key: filterKey, selection: empty() });
    if (state.key !== filterKey) setState({ key: filterKey, selection: empty() });
    const selection = state.key === filterKey ? state.selection : empty();
    const setSelection = (selection: Selection) => setState({ key: filterKey, selection });
    const rowSelectionModel = useMemo<RowSelectionModel>(
        () => ({
            type: 'include',
            ids: new Set(selection.mode === 'EXPLICIT' ? selection.eans : visibleEans),
        }),
        [selection, visibleEans],
    );
    return {
        filterKey,
        selection,
        count: selectionCount(selection),
        rowSelectionModel,
        clear: () => setSelection(empty()),
        selectAll: (estimatedCount: number) => {
            if (ready)
                setSelection({ mode: 'FILTERED', filter: actualFilter(params), estimatedCount });
        },
        changeRowSelection: (model: RowSelectionModel) => {
            if (!ready || selection.mode === 'FILTERED' || model.type !== 'include') return;
            setSelection({ mode: 'EXPLICIT', eans: [...model.ids].map(String) });
        },
    };
};
