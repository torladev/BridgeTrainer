import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installCardBack } from './ui/cardBack';
import './styles.css';

installCardBack();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
