import React from 'react';
import ReactDOM from 'react-dom/client';

import { App } from './App';
import { registerDemoDependencies } from './di';
import './index.css';

void bootstrap();

async function bootstrap(): Promise<void> {
  await registerDemoDependencies();

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
