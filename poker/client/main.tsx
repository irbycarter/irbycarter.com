import { createRoot } from 'react-dom/client';
import Home from '../app/page';
import '../app/globals.css';
import '../../arcade/theme.css';

const root = document.getElementById('root');
if (!root) throw new Error('Poker application root is missing.');

createRoot(root).render(<Home />);
