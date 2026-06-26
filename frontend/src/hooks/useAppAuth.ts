import { useAuth0 } from '@auth0/auth0-react';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

interface AppAuth {
  isAuthenticated: boolean;
  isLoading: boolean;
  getToken: () => Promise<string>;
  user: { email?: string } | undefined;
  logout: (opts?: object) => void;
}

export function useAppAuth(): AppAuth {
  const auth0 = useAuth0();

  if (DEMO_MODE) {
    return {
      isAuthenticated: true,
      isLoading: false,
      getToken: async () => 'demo-token',
      user: { email: 'demo@local' },
      logout: () => {},
    };
  }

  return {
    isAuthenticated: auth0.isAuthenticated,
    isLoading: auth0.isLoading,
    getToken: () =>
      auth0.getAccessTokenSilently({
        authorizationParams: { audience: import.meta.env.VITE_AUTH0_AUDIENCE },
      }),
    user: auth0.user,
    logout: (opts?: object) =>
      auth0.logout(opts as Parameters<typeof auth0.logout>[0]),
  };
}
