import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App.jsx';
import './app/global.css';
import './shared/transitions/viewTransitions.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
