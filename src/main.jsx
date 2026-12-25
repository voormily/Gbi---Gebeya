/**
 * Application Entry Point (`main.jsx`)
 *
 * Mounts the React `<App />` root inside `<StrictMode>` and loads global stylesheets in strict
 * cascade order (`variables.css` -> `global.css` -> `components.css` -> `home.css` -> `pages.css`).
 * Keep CSS imports ordered so design tokens are available to all downstream styles.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/variables.css';
import './styles/global.css';
import './styles/components.css';
import './styles/home.css';
import './styles/pages.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
