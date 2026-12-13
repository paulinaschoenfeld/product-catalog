import { AppBar, Box, Container, Link, Stack, Toolbar, Typography } from '@mui/material';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import { workspaceMedia } from '../shared/utils/workspaceLayout';

export const Layout = () => {
    const listWorkspace = useLocation().pathname === '/products';
    return (
        <Box
            sx={{
                minHeight: '100dvh',
                [workspaceMedia]: listWorkspace
                    ? {
                          height: '100dvh',
                          display: 'flex',
                          flexDirection: 'column',
                          overflow: 'hidden',
                      }
                    : {},
            }}
        >
            <AppBar
                position="sticky"
                elevation={0}
                sx={{ flexShrink: 0 }}
            >
                <Toolbar sx={{ gap: 2, minHeight: 76 }}>
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, 8px)',
                            gap: '3px',
                            p: 1.2,
                            bgcolor: 'primary.dark',
                            borderRadius: 2,
                        }}
                        aria-hidden
                    >
                        {[0, 1, 2, 3].map((tile) => (
                            <Box
                                key={tile}
                                sx={{
                                    width: 8,
                                    height: 8,
                                    bgcolor: tile === 3 ? 'primary.light' : 'common.white',
                                    borderRadius: '2px',
                                }}
                            />
                        ))}
                    </Box>
                    <Typography
                        variant="h6"
                        component="div"
                        sx={{ fontWeight: 650 }}
                    >
                        Product Catalog
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{
                            ml: 'auto',
                            color: 'inherit',
                            opacity: 0.8,
                            display: { xs: 'none', sm: 'block' },
                        }}
                    >
                        Catalog management
                    </Typography>
                </Toolbar>
            </AppBar>
            <Container
                component="main"
                maxWidth="xl"
                sx={{
                    py: { xs: 3, md: 5 },
                    [workspaceMedia]: listWorkspace
                        ? {
                              flex: 1,
                              minHeight: 0,
                              display: 'flex',
                              flexDirection: 'column',
                          }
                        : {},
                }}
            >
                <Outlet />
            </Container>
        </Box>
    );
};

export const NotFound = () => {
    return (
        <Stack spacing={2}>
            <Typography
                variant="h4"
                component="h1"
            >
                Page not found
            </Typography>
            <Link
                component={RouterLink}
                to="/products"
            >
                Return to products
            </Link>
        </Stack>
    );
};
