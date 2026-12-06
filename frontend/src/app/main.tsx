import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import '../styles/index.css';

import '../styles/unified-theme.css';
import '../styles/admin-console.css';
import '../styles/public-site.css';

createRoot(document.getElementById('root')!).render(<App />);
