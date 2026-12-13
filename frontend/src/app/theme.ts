import { createTheme } from '@mui/material/styles';
import type {} from '@mui/x-data-grid/themeAugmentation';

const colours = {
    primary: '#4055b5',
    success: '#237650',
    workspace: '#f4f6fa',
    ink: '#17243b',
    secondaryText: '#526077',
    border: '#dde3ed',
    gridHeader: '#f5f7fb',
};

export const theme = createTheme({
    palette: {
        primary: { main: colours.primary },
        success: { main: colours.success },
        background: { default: colours.workspace },
        text: { primary: colours.ink, secondary: colours.secondaryText },
    },
    typography: {
        fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
        h4: { letterSpacing: '-0.04em' },
        overline: { fontWeight: 700, letterSpacing: '0.12em' },
    },
    shape: { borderRadius: 10 },
    components: {
        MuiAppBar: { styleOverrides: { root: { backgroundColor: colours.ink, color: '#ffffff' } } },
        MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
        MuiPaper: {
            styleOverrides: { outlined: { borderColor: colours.border, backgroundImage: 'none' } },
        },
        MuiDataGrid: {
            styleOverrides: {
                root: {
                    border: 0,
                    '--DataGrid-containerBackground': colours.gridHeader,
                    '& .MuiDataGrid-columnHeaders, & .MuiDataGrid-columnHeader, & .MuiDataGrid-columnHeaders .MuiDataGrid-filler, & .MuiDataGrid-scrollbarFiller--header':
                        {
                            backgroundColor: colours.gridHeader,
                        },
                },
                cell: { display: 'flex', alignItems: 'center' },
            },
        },
    },
});
