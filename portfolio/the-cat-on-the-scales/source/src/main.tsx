import { createRoot } from 'react-dom/client';
import { Game } from './ui/Game.tsx';

createRoot(document.getElementById('the-cat-on-the-scales')!).render(<Game />);
