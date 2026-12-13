import { createTheme } from '@mui/material/styles'
export const theme = createTheme({
  palette: { primary: { main: '#4055b5' }, success: { main: '#237650' }, background: { default: '#f4f6fa' }, text: { primary: '#17243b', secondary: '#526077' } },
  typography: { fontFamily: 'Inter, "Segoe UI", Arial, sans-serif', h4: { letterSpacing: '-0.04em' }, overline: { fontWeight: 700, letterSpacing: '0.12em' } },
  shape: { borderRadius: 10 },
  components: { MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiPaper: { styleOverrides: { outlined: { borderColor: '#dde3ed', backgroundImage: 'none' } } } },
})
