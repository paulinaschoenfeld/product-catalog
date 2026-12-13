import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, CircularProgress, Stack } from '@mui/material';
import { QueryError } from '../../shared/components/QueryError';
import { fetchCategories, fetchCategoryAttributes } from '../categories/api';
import { flattenCategories } from '../categories/utils/flattenCategories';
import { fetchProduct } from './api';
import { ProductForm } from './components/ProductForm';
import { safeReturnUrl } from './utils/form';
import { useState } from 'react';
import type { ProductResponse } from '../../types/product';
import type { EffectiveAttribute } from '../../types/attribute';
import type { CategoryOption } from '../categories/types/category-option';

export const ProductEditorPage = () => {
    const { ean } = useParams();
    const location = useLocation();
    // Keep the initial server snapshot until an explicit reload in the editor.
    const [snapshot, setSnapshot] = useState<{
        ean?: string;
        product?: ProductResponse;
        definitions: EffectiveAttribute[];
        categories: CategoryOption[];
    } | null>(null);
    const product = useQuery({
        queryKey: ['product', ean],
        queryFn: ({ signal }) => fetchProduct(ean!, signal),
        enabled: !!ean,
        refetchOnWindowFocus: false,
    });
    const categories = useQuery({
        queryKey: ['categories'],
        queryFn: ({ signal }) => fetchCategories(signal),
    });
    const attributes = useQuery({
        queryKey: ['category-attributes', product.data?.categoryId],
        queryFn: ({ signal }) => fetchCategoryAttributes(product.data!.categoryId, signal),
        enabled: !!product.data,
    });
    const error = categories.error ?? (ean ? (product.error ?? attributes.error) : null);
    const ready = snapshot?.ean === ean ? snapshot : null;
    if (!ready && categories.data && (!ean || (product.data && attributes.data)) && !error) {
        setSnapshot({
            ean,
            product: ean ? product.data : undefined,
            definitions: ean ? attributes.data! : [],
            categories: flattenCategories(categories.data),
        });
    }
    if (ready)
        return (
            <ProductForm
                key={ean ?? 'new'}
                product={ready.product}
                definitions={ready.definitions}
                categories={ready.categories}
                returnUrl={safeReturnUrl(
                    (location.state as { returnUrl?: unknown } | null)?.returnUrl,
                )}
            />
        );
    if (error)
        return (
            <Stack spacing={2}>
                <Button
                    component={RouterLink}
                    to={safeReturnUrl(
                        (location.state as { returnUrl?: unknown } | null)?.returnUrl,
                    )}
                >
                    Back to products
                </Button>
                <QueryError
                    error={error}
                    retry={() => {
                        void categories.refetch();
                        if (ean) {
                            void product.refetch();
                            if (product.data) void attributes.refetch();
                        }
                    }}
                />
            </Stack>
        );
    return <CircularProgress aria-label="Loading product form" />;
};
