import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { FieldPath } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../../api/client';
import type { ProductResponse } from '../../../types/product';
import type { EffectiveAttribute } from '../../../types/attribute';
import type { ProductFormModel } from '../types/form';
import {
    backendErrorPath,
    changeAttributes,
    emptyForm,
    fromProduct,
    lostAttributes,
    toPayload,
} from '../utils/form';
import { createProductResolver, serverIssue } from '../utils/validation';
import type { ServerIssue } from '../utils/validation';
import { createProduct, fetchProduct, updateProduct } from '../api';
import { fetchCategoryAttributes } from '../../categories/api';
import { useNotification } from '../../../shared/hooks/useNotification';

export const useProductEditor = (
    product: ProductResponse | undefined,
    definitions: EffectiveAttribute[],
    onSaved: () => void,
) => {
    const serverIssues = useRef<ServerIssue[]>([]);
    const form = useForm<ProductFormModel>({
        defaultValues: product ? fromProduct(product, definitions) : emptyForm(),
        resolver: (model, context, options) =>
            createProductResolver(serverIssues)(model, context, options),
        mode: 'onTouched',
        reValidateMode: 'onChange',
        shouldFocusError: false,
    });
    const values = useWatch({ control: form.control });
    const { trigger } = form;
    // Validate dependencies together. Presentation separately gates errors by touch/activation/submit.
    useEffect(() => {
        void trigger();
    }, [values, trigger]);
    const client = useQueryClient();
    const notify = useNotification();
    const [conflict, setConflict] = useState(false);
    const [updatedAt, setUpdatedAt] = useState(product?.updatedAt);
    const [error, setError] = useState('');
    const [categoryLoading, setCategoryLoading] = useState(false);
    const [categoryError, setCategoryError] = useState('');
    const [pendingCategory, setPendingCategory] = useState<{
        id: number;
        definitions: EffectiveAttribute[];
    } | null>(null);
    const requestId = useRef(0);
    const mappedFailure = useRef(false);
    useEffect(() => {
        if (
            mappedFailure.current &&
            !conflict &&
            !form.formState.isValidating &&
            serverIssues.current.length === 0
        ) {
            setError('');
            mappedFailure.current = false;
        }
    }, [values, conflict, form.formState.isValidating]);
    const saving = useRef(false);
    const mutation = useMutation({
        mutationFn: async (model: ProductFormModel) => {
            const payload = toPayload(model);
            return product
                ? updateProduct(model.ean, payload.update)
                : createProduct(payload.create);
        },
        retry: false,
    });
    const applyCategory = (id: number, definitions: EffectiveAttribute[]) => {
        form.setValue('attributes', changeAttributes(form.getValues('attributes'), definitions), {
            shouldDirty: true,
        });
        form.setValue('categoryId', id, { shouldDirty: true });
        void form.trigger();
        setPendingCategory(null);
    };
    const selectCategory = async (id: number) => {
        if (saving.current) return;
        const token = ++requestId.current;
        setPendingCategory(null);
        setCategoryError('');
        if (id === form.getValues('categoryId')) {
            setCategoryLoading(false);
            return;
        }
        setCategoryLoading(true);
        try {
            const next = await client.fetchQuery({
                queryKey: ['category-attributes', id],
                queryFn: ({ signal }) => fetchCategoryAttributes(id, signal),
                staleTime: 0,
            });
            if (requestId.current !== token) return;
            if (lostAttributes(form.getValues('attributes'), next).length)
                setPendingCategory({ id, definitions: next });
            else applyCategory(id, next);
        } catch (e) {
            if (requestId.current === token)
                setCategoryError(
                    e instanceof Error ? e.message : 'Failed to load category attributes.',
                );
        } finally {
            if (requestId.current === token) setCategoryLoading(false);
        }
    };
    const save = async (model: ProductFormModel) => {
        if (saving.current || categoryLoading || pendingCategory || categoryError) return;
        saving.current = true;
        setError('');
        try {
            const saved = await mutation.mutateAsync(model);
            client.setQueryData(['product', saved.ean], saved);
            void client.invalidateQueries({ queryKey: ['products'] });
            form.reset(model);
            notify(
                product ? 'Product saved successfully.' : 'Product created successfully.',
                'success',
            );
            onSaved();
        } catch (e) {
            if (e instanceof ApiError && e.status === 409) {
                if (product) setConflict(true);
                else {
                    const message = 'A product with this EAN already exists.';
                    serverIssues.current.push(serverIssue('ean', message, model));
                    form.setError('ean', { type: 'server', message });
                }
            }
            const unknown: string[] = [];
            if (e instanceof ApiError)
                Object.entries(e.problem.errors ?? {}).forEach(([key, message]) => {
                    const path = backendErrorPath(key, model, toPayload(model).paths);
                    if (path) {
                        serverIssues.current.push(serverIssue(path, message, model));
                        form.setError(path as FieldPath<ProductFormModel>, {
                            type: 'server',
                            message,
                        });
                    } else unknown.push(`${key}: ${message}`);
                });
            mappedFailure.current =
                unknown.length === 0 &&
                serverIssues.current.length > 0 &&
                !(e instanceof ApiError && e.status === 409 && product);
            setError(
                [e instanceof Error ? e.message : 'Failed to save product.', ...unknown].join(' '),
            );
            notify('Failed to save product.', 'error');
            void form.trigger();
        } finally {
            saving.current = false;
        }
    };
    const reload = async () => {
        ++requestId.current;
        setPendingCategory(null);
        setCategoryLoading(false);
        setCategoryError('');
        setError('');
        try {
            const latest = await client.fetchQuery({
                queryKey: ['product', product!.ean],
                queryFn: ({ signal }) => fetchProduct(product!.ean, signal),
                staleTime: 0,
            });
            const attrs = await client.fetchQuery({
                queryKey: ['category-attributes', latest.categoryId],
                queryFn: ({ signal }) => fetchCategoryAttributes(latest.categoryId, signal),
                staleTime: 0,
            });
            serverIssues.current = [];
            form.reset(fromProduct(latest, attrs));
            setUpdatedAt(latest.updatedAt);
            setConflict(false);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to reload product.');
        }
    };
    return {
        form,
        updatedAt,
        save,
        invalidSubmit: () =>
            notify('Please correct the highlighted fields before saving.', 'error'),
        reload,
        conflict,
        error,
        categoryLoading,
        categoryError,
        pendingCategory,
        selectCategory,
        confirmCategory: () => {
            if (pendingCategory) applyCategory(pendingCategory.id, pendingCategory.definitions);
        },
        cancelCategory: () => setPendingCategory(null),
        isSaving: mutation.isPending,
    };
};
