import '../ui/tokens.css';
import '../ui/typography.css';
import '../ui/ui.css';
import './app.css';
import { bootstrap } from './bootstrap';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

void bootstrap(container);
