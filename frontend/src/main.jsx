import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { warmUpServer } from './services/api';
import './styles/tokens.css';
import './styles/base.css';
import './styles/main.css';

warmUpServer();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
