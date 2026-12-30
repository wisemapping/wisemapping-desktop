import './platform/install';
// The font of the web app, which gets it from the network.
import '@fontsource/figtree/300.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/500.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initAnalytics } from './analytics/analytics';
import { IN_APP } from './platform/env';
import { installTitle } from './platform/title';

void initAnalytics();
if (IN_APP) installTitle();

const container = document.getElementById('root');
if (!container) throw new Error('There is no #root in the page');
createRoot(container).render(<App />);
