import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { EditorApp } from './EditorApp';
import { ErrorBoundary } from '../ui/ErrorBoundary';

const root = document.getElementById('root');
if (!root) throw new Error('No #root element');
createRoot(root).render(
  <ErrorBoundary>
    <React.StrictMode>
      <EditorApp />
    </React.StrictMode>
  </ErrorBoundary>,
);
