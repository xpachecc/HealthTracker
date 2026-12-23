import '../ui/theme.css';
import { bootstrap } from './bootstrap';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

void bootstrap(container);
