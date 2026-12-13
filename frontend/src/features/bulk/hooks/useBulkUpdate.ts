import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useBeforeUnload, useBlocker } from 'react-router-dom';
import { ApiError } from '../../../api/client';
import { useNotification } from '../../../shared/hooks/useNotification';
import type { ProductFormModel } from '../../products/types/form';
import type { ServerIssue } from '../../products/utils/validation';
import { serverIssue } from '../../products/utils/validation';
import { emptyForm } from '../../products/utils/form';
import { bulkUpdate } from '../api';
import type { BulkScope } from '../types/bulk';
import { createBulkResolver, replacement, resultMessage, resultSeverity } from '../utils/bulk';

export const useBulkUpdate = (scope: BulkScope, onComplete: () => void, ready: boolean) => {
    const resultsReady = useRef(ready);
    useEffect(() => {
        resultsReady.current = ready;
    }, [ready]);
    const server = useRef<ServerIssue[]>([]);
    const form = useForm<ProductFormModel>({
        defaultValues: emptyForm(),
        resolver: (model, context, options) => createBulkResolver(server)(model, context, options),
        mode: 'onTouched',
        reValidateMode: 'onChange',
    });
    const values = useWatch({ control: form.control });
    const { trigger } = form;
    useEffect(() => {
        void trigger();
    }, [values, trigger]);
    const client = useQueryClient();
    const notify = useNotification();
    const locked = useRef(false);
    const [error, setError] = useState('');
    const [unknown, setUnknown] = useState(false);
    const mutation = useMutation({ mutationFn: bulkUpdate, retry: false });
    const blocked = useBlocker(mutation.isPending);
    useEffect(() => {
        if (blocked.state === 'blocked') blocked.reset();
    }, [blocked]);
    useBeforeUnload((event) => {
        if (locked.current) {
            event.preventDefault();
            event.returnValue = '';
        }
    });
    const refresh = () =>
        Promise.all([
            client.invalidateQueries({ queryKey: ['products'] }),
            client.invalidateQueries({ queryKey: ['product'] }),
        ]);
    const execute = () =>
        form.handleSubmit(async (model) => {
            if (locked.current || unknown || mutation.data || !resultsReady.current) return;
            locked.current = true;
            setError('');
            const { values, paths } = replacement(model);
            const selection = scope.selection;
            try {
                const result = await mutation.mutateAsync({
                    ...(selection.mode === 'EXPLICIT'
                        ? { mode: selection.mode, eans: selection.eans }
                        : { mode: selection.mode, filter: selection.filter }),
                    attributeCode: model.attributes[0].definition.code,
                    values,
                });
                onComplete();
                notify(resultMessage(result), resultSeverity(result));
                await refresh();
            } catch (failure) {
                const uncertain =
                    !(failure instanceof ApiError) ||
                    failure.status === 0 ||
                    failure.status >= 500 ||
                    failure.status === 408;
                setUnknown(uncertain);
                const message = uncertain
                    ? 'The operation outcome is unknown. Some products may have been updated. Refresh data and review products before attempting another operation.'
                    : failure.message;
                const details =
                    failure instanceof ApiError
                        ? Object.entries(failure.problem.errors ?? {})
                              .map(([key, value]) => `${key}: ${value}`)
                              .join('; ')
                        : '';
                setError(details ? `${message} ${details}` : message);
                notify(message, 'error');
                if (failure instanceof ApiError) {
                    Object.entries(failure.problem.errors ?? {}).forEach(([key, message]) => {
                        const match = /^values\[(\d+)\](?:\..*)?$/.exec(key);
                        const path = match ? paths[Number(match[1])] : null;
                        if (path) server.current.push(serverIssue(path, message, model));
                    });
                    await form.trigger();
                }
                if (uncertain) {
                    onComplete();
                    await refresh();
                }
            } finally {
                locked.current = false;
            }
        })();
    const clearServerErrors = () => {
        server.current = [];
    };
    return { form, mutation, execute, error, unknown, clearServerErrors };
};
