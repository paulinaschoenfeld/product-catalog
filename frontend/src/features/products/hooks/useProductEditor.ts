import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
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
    validateForm,
} from '../utils/form';
import { createProduct, fetchProduct, updateProduct } from '../api';
import { fetchCategoryAttributes } from '../../categories/api';
import { useNotification } from '../../../shared/hooks/useNotification';

export const useProductEditor = (
    product: ProductResponse | undefined,
    definitions: EffectiveAttribute[],
    onSaved: () => void,
) => {
    const form = useForm<ProductFormModel>({
        defaultValues: product ? fromProduct(product, definitions) : emptyForm(),
    });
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
        form.clearErrors();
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
        form.clearErrors();
        const errors = validateForm(model);
        if (Object.keys(errors).length) {
            Object.entries(errors).forEach(([path, message]) =>
                form.setError(path as FieldPath<ProductFormModel>, { message }),
            );
            setError('Please correct the highlighted fields.');
            return;
        }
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
                else form.setError('ean', { message: 'A product with this EAN already exists.' });
            }
            const unknown: string[] = [];
            if (e instanceof ApiError)
                Object.entries(e.problem.errors ?? {}).forEach(([key, message]) => {
                    const path = backendErrorPath(key, model, toPayload(model).paths);
                    if (path) form.setError(path as FieldPath<ProductFormModel>, { message });
                    else unknown.push(`${key}: ${message}`);
                });
            setError(
                [e instanceof Error ? e.message : 'Failed to save product.', ...unknown].join(' '),
            );
            notify('Failed to save product.', 'error');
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
