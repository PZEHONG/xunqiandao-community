import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider, StyledEngineProvider } from '@mui/material';
import { HashRouter } from 'react-router-dom';
import { theme } from './theme';
import { replaceLegacyHash } from './app/legacyHash';
import { App } from './app/App';
replaceLegacyHash();
createRoot(document.getElementById('root')!).render(<StrictMode><StyledEngineProvider injectFirst><ThemeProvider theme={theme}><CssBaseline /><HashRouter><App /></HashRouter></ThemeProvider></StyledEngineProvider></StrictMode>);
