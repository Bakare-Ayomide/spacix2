import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import './admin.css';
import { AdminApp } from './AdminApp';

export function mountAdminApp(host: HTMLElement): () => void {
  const root: Root = createRoot(host);
  root.render(
    <React.StrictMode>
      <AdminApp />
    </React.StrictMode>
  );
  return () => {
    root.unmount();
  };
}
