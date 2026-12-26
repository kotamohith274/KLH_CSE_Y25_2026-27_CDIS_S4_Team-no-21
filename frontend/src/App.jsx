import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { Layout } from './components/Layout';
import { ComparisonPage } from './pages/ComparisonPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { PlaygroundPage } from './pages/PlaygroundPage';
import { SettingsPage } from './pages/SettingsPage';

const VALID_PATHS = ['/', '/playground', '/history', '/comparison', '/settings'];

function normalizePath(rawPath) {
  return VALID_PATHS.includes(rawPath) ? rawPath : '/';
}

export default function App() {
  const [currentPath, setCurrentPath] = useState(() => normalizePath(window.location.pathname));
  const [health, setHealth] = useState(null);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await api.getHealth();
      setHealth(res);
    } catch {
      setHealth({
        status: 'offline',
        services: {
          mongodb: { connected: false },
          ollama: { reachable: false },
        },
      });
    }
  }, []);

  useEffect(() => {
    refreshHealth();
    const timer = setInterval(refreshHealth, 30000);
    return () => clearInterval(timer);
  }, [refreshHealth]);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (path) => {
    const target = normalizePath(path);
    if (target !== window.location.pathname) {
      window.history.pushState({}, '', target);
    }
    setCurrentPath(target);
  };

  return (
    <Layout currentPath={currentPath} onNavigate={navigate} health={health}>
      {currentPath === '/' && <DashboardPage onNavigate={navigate} />}
      {currentPath === '/playground' && <PlaygroundPage onRequestCompleted={refreshHealth} />}
      {currentPath === '/history' && <HistoryPage />}
      {currentPath === '/comparison' && <ComparisonPage />}
      {currentPath === '/settings' && <SettingsPage />}
    </Layout>
  );
}
