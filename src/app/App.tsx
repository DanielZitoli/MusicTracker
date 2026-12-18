import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { AnalyzePage } from '../features/analyze/AnalyzePage';
import { PlaylistEditPage } from '../features/playlists/PlaylistEditPage';
import { PlaylistPage } from '../features/playlists/PlaylistPage';
import { PlaylistsPage } from '../features/playlists/PlaylistsPage';
import { MeasureEditPage } from '../features/properties/MeasureEditPage';
import { MeasurePage } from '../features/properties/MeasurePage';
import { MoodEditPage } from '../features/properties/MoodEditPage';
import { MoodPage } from '../features/properties/MoodPage';
import { PropertiesPage } from '../features/properties/PropertiesPage';
import { PropertyEditPage } from '../features/properties/PropertyEditPage';
import { PropertyPage } from '../features/properties/PropertyPage';
import { SongBankPage } from '../features/songBank/SongBankPage';
import { useAppSelector } from './store';
import { theme } from './theme';
import { TopBar } from './TopBar';
import { UndoBar } from './UndoBar';

export function App() {
  const { status, error } = useAppSelector((state) => state.ui);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <HashRouter>
        <TopBar />
        <Box component="main" sx={{ px: { xs: 2, md: 4 }, pb: 6, maxWidth: 1400, mx: 'auto' }}>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          {status === 'ready' && (
            <Routes>
              <Route path="/" element={<SongBankPage />} />
              <Route path="/properties" element={<PropertiesPage />} />
              <Route path="/properties/moods/:moodId" element={<MoodPage />} />
              <Route path="/properties/moods/:moodId/edit" element={<MoodEditPage />} />
              <Route path="/properties/measures/:measureId" element={<MeasurePage />} />
              <Route path="/properties/measures/:measureId/edit" element={<MeasureEditPage />} />
              <Route path="/properties/:propertyId" element={<PropertyPage />} />
              <Route path="/properties/:propertyId/edit" element={<PropertyEditPage />} />
              <Route path="/playlists" element={<PlaylistsPage />} />
              <Route path="/playlists/:playlistId" element={<PlaylistPage />} />
              <Route path="/playlists/:playlistId/edit" element={<PlaylistEditPage />} />
              <Route path="/analyze" element={<AnalyzePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </Box>
        <UndoBar />
      </HashRouter>
    </ThemeProvider>
  );
}
