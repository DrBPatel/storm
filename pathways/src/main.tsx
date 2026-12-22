import '@fontsource/dosis/latin-600.css';
import '@fontsource/dosis/latin-700.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isHosted } from './host';
import { connect } from './store';

// Hosted pages load saved modules first, so nobody edits an old copy.
if (isHosted) await connect();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
