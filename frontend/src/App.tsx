import { useEffect } from 'react';
import { Auth0Provider } from '@auth0/auth0-react';
import { DashboardPage } from './pages/DashboardPage';
import { setupAxiosInterceptors } from './services/api';
import { useAppAuth } from './hooks/useAppAuth';

function AppContent() {
  const { isLoading, isAuthenticated, getToken } = useAppAuth();

  useEffect(() => {
    const cleanup = setupAxiosInterceptors(getToken);
    return cleanup;
  }, [getToken]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-400 mx-auto mb-4"></div>
          <p className="text-gray-400 text-sm">Verificando autenticación...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <div className="text-6xl mb-6">☀️</div>
          <h1 className="text-3xl font-bold text-white mb-2">IoT Energy Dashboard</h1>
          <p className="text-gray-400 mb-8">
            Monitoreo de energía solar en tiempo real. Inicia sesión para acceder al dashboard.
          </p>
        </div>
      </div>
    );
  }

  return <DashboardPage />;
}

export default function App() {
  return (
    <Auth0Provider
      domain={import.meta.env.VITE_AUTH0_DOMAIN || 'demo.placeholder.auth0.com'}
      clientId={import.meta.env.VITE_AUTH0_CLIENT_ID || 'demo-client-id'}
      authorizationParams={{
        redirect_uri: import.meta.env.VITE_AUTH0_REDIRECT_URI || window.location.origin,
        audience: import.meta.env.VITE_AUTH0_AUDIENCE,
      }}
    >
      <AppContent />
    </Auth0Provider>
  );
}
