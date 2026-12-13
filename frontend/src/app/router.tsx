import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ProductListPage } from '../features/products/ProductListPage';
import { Layout, NotFound } from './Layout';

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
            // Future product create/edit pages belong beside this list route.
            { path: '*', element: <NotFound /> },
        ],
    },
]);
