import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ProductListPage } from '../features/products/ProductListPage';
import { Layout, NotFound } from './Layout';
import { ProductEditorPage } from '../features/products/ProductEditorPage';

export const router = createBrowserRouter([
    {
        element: <Layout />,
        children: [
            {
                index: true,
                element: (
                    <Navigate
                        to="/products"
                        replace
                    />
                ),
            },
            { path: '/products', element: <ProductListPage /> },
            { path: '/products/new', element: <ProductEditorPage /> },
            { path: '/products/:ean/edit', element: <ProductEditorPage /> },
            { path: '*', element: <NotFound /> },
        ],
    },
]);
