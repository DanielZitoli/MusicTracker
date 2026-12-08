import '@fontsource-variable/figtree';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { App } from './app/App';
import { makeStore } from './app/store';
import { createIndexedDbStore } from './sync/indexedDbCache';
import { startPersistence } from './sync/persistence';

const store = makeStore();
// Until sign-in exists (milestone 6) there is a single local user.
const persistence = startPersistence(store, createIndexedDbStore('local'));
// Ask the browser not to clear the library when space runs low: it is the only copy.
void navigator.storage?.persist?.();
window.addEventListener('pagehide', () => void persistence.flush());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);
