import { createTheme } from '@mui/material/styles';

declare module '@mui/material/styles' {
  interface TypeBackground {
    /** The fixed top bar: a shade apart from the page. */
    banner: string;
  }
}

const border = '#e6e3ee';
// Menus and pop-up lists float, so they keep a soft shadow.
const floating = { border: `1px solid ${border}`, boxShadow: '0 8px 24px rgb(31 27 45 / 8%)' };

export const theme = createTheme({
  palette: {
    primary: { main: '#6750d8', light: '#ede9fd' },
    background: { default: '#faf9fd', paper: '#ffffff', banner: '#f1eefb' },
    text: { primary: '#1f1b2d', secondary: '#6b6680' },
    divider: border,
  },
  shape: { borderRadius: 20 },
  typography: {
    fontFamily: "'Figtree Variable', system-ui, sans-serif",
    h1: { fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.02em' },
    h2: { fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.01em' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    // Buttons are outlined. Use "contained" for the main action or a toggle that is on,
    // and "text" only for Cancel-like buttons and links back.
    MuiButton: {
      defaultProps: { disableElevation: true, variant: 'outlined' },
      styleOverrides: { root: { borderRadius: 999, paddingInline: 20 } },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 999 } } },
    MuiPaper: { defaultProps: { elevation: 0 } },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
    },
    MuiMenu: { styleOverrides: { paper: floating } },
    MuiAutocomplete: { styleOverrides: { paper: floating } },
    MuiTabs: {
      styleOverrides: {
        root: { minHeight: 0, padding: 4, borderRadius: 999, border: `1px solid ${border}`, background: '#ffffff' },
        indicator: { display: 'none' },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: ({ theme }) => ({
          minHeight: 36,
          minWidth: 0,
          padding: '6px 18px',
          borderRadius: 999,
          textTransform: 'none',
          fontWeight: 600,
          '&.Mui-selected': { background: theme.palette.primary.light },
        }),
      },
    },
  },
});
