import Box from '@mui/material/Box';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { AnalyzePage } from '../features/analyze/AnalyzePage';
import { PlaylistsPage } from '../features/playlists/PlaylistsPage';
import { PropertiesPage } from '../features/properties/PropertiesPage';
import { SongBankPage } from '../features/songBank/SongBankPage';
import { theme } from './theme';
import { TopBar } from './TopBar';

export function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <HashRouter>
        <TopBar />
        <Box component="main" sx={{ px: { xs: 2, md: 4 }, pb: 6, maxWidth: 1400, mx: 'auto' }}>
          <Routes>
            <Route path="/" element={<SongBankPage />} />
            <Route path="/properties" element={<PropertiesPage />} />
            <Route path="/playlists" element={<PlaylistsPage />} />
            <Route path="/analyze" element={<AnalyzePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Box>
      </HashRouter>
    </ThemeProvider>
  );
}
