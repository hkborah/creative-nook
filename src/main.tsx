import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider, HandleSSOCallback } from '@clerk/react';
import './index.css';
import App from './App.tsx';

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? '';

function Root() {
  // Clerk redirects here after an OAuth sign-in when the flow needs another step.
  if (publishableKey && window.location.pathname === '/sso-callback') {
    return (
      <HandleSSOCallback
        navigateToApp={({ session, decorateUrl }) => {
          if (session?.currentTask) return;
          const url = decorateUrl('/');
          if (url.startsWith('http')) {
            window.location.href = url;
            return;
          }
          window.location.replace('/');
        }}
        navigateToSignIn={() => window.location.replace('/')}
        navigateToSignUp={() => window.location.replace('/')}
      />
    );
  }
  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {publishableKey ? (
      <ClerkProvider publishableKey={publishableKey}>
        <Root />
      </ClerkProvider>
    ) : (
      <Root />
    )}
  </StrictMode>,
);
