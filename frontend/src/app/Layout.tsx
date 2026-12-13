import { AppBar, Box, Container, Link, Stack, Toolbar, Typography } from '@mui/material'
import { Link as RouterLink, Outlet } from 'react-router-dom'

export function Layout() {
  return <><AppBar position="static" elevation={0} sx={{ bgcolor: '#17243b' }}>
    <Toolbar sx={{ gap: 2, minHeight: 76 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 8px)', gap: '3px', p: 1.2, bgcolor: '#34446a', borderRadius: 2 }} aria-hidden>
        {[0, 1, 2, 3].map(tile => <Box key={tile} sx={{ width: 8, height: 8, bgcolor: tile === 3 ? '#a6b5ff' : '#fff', borderRadius: '2px' }} />)}
      </Box>
      <Typography variant="h6" component="div" sx={{ fontWeight: 650 }}>Product Catalog</Typography>
      <Typography variant="body2" sx={{ ml: 'auto', color: '#c4cce1', display: { xs: 'none', sm: 'block' } }}>Catalog management</Typography>
    </Toolbar>
  </AppBar><Container component="main" maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}><Outlet /></Container></>
}

export function NotFound() {
  return <Stack spacing={2}><Typography variant="h4" component="h1">Page not found</Typography>
    <Link component={RouterLink} to="/products">Return to products</Link></Stack>
}
