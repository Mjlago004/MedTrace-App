import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const container = document.getElementById('root');

// `getElementById('root')!` asserted a node that might not exist; a missing
// mount point produced an opaque null-property error and a blank page.
if (!container) {
  throw new Error('MedTrace could not start: no #root element was found in the document.');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
