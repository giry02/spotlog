import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './theme.css';
import './product-ux-refinement.css';
import './navigation-spacing.css';
import './consumer-density.css';

const entryUrl = new URL(window.location.href);
const sharedRoute = entryUrl.searchParams.get('share');
if (sharedRoute && /^(?:places-guide|(?:group|journey|recommendation)-[a-z0-9_-]+)$/i.test(sharedRoute)) {
  if (!entryUrl.hash) entryUrl.hash = sharedRoute;
  entryUrl.searchParams.delete('share');
  window.history.replaceState(window.history.state, '', entryUrl);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
