// Main entry point for the React application
// This file starts the entire frontend app

import { Buffer } from 'buffer';
(window as any).Buffer = Buffer;

import React from 'react'; // React library for building user interfaces
import ReactDOM from 'react-dom/client'; // React's rendering library
import App from './App'; // Our main App component
import './index.css'; // Global CSS styles

// Create a React root and render our App component into the HTML element with id 'root'
// This is where the entire donation vault interface gets displayed in the browser
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode> {/* StrictMode helps catch potential problems in development */}
    <App /> {/* Our main application component */}
  </React.StrictMode>,
);
