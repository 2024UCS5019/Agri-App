'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { AlertCircle } from 'lucide-react';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: any) => void;
          renderButton: (parent: HTMLElement, options: any) => void;
          prompt: (momentNotification?: any) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  onSuccess: (credential: string) => void;
  onError: (errorMsg: string) => void;
  loading?: boolean;
}

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

const GoogleSignInButtonInner: React.FC<GoogleSignInButtonProps> = ({
  onSuccess,
  onError,
  loading = false,
}) => {
  const { theme } = useTheme();
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [clientMissing, setClientMissing] = useState(false);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  // 1. Load Google Identity Services script once
  useEffect(() => {
    if (!clientId) {
      setClientMissing(true);
      return;
    }

    if (window.google?.accounts?.id) {
      setScriptLoaded(true);
      return;
    }

    const handleLoad = () => setScriptLoaded(true);
    const handleError = () =>
      onErrorRef.current('Failed to load Google Identity Services. Check your internet connection.');

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`
    );

    if (existingScript) {
      existingScript.addEventListener('load', handleLoad);
      existingScript.addEventListener('error', handleError);
      return () => {
        existingScript.removeEventListener('load', handleLoad);
        existingScript.removeEventListener('error', handleError);
      };
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);
    document.body.appendChild(script);

    return () => {
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };
  }, [clientId]);

  // 2. Initialize GIS and render official button (only when scriptLoaded, theme, or clientId changes)
  useEffect(() => {
    if (!scriptLoaded || !buttonContainerRef.current || !clientId) return;

    try {
      window.google?.accounts.id.initialize({
        client_id: clientId,
        callback: (response: { credential?: string }) => {
          if (response?.credential) {
            onSuccessRef.current(response.credential);
          } else {
            onErrorRef.current('Google did not return valid credentials. Please try again.');
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      const containerWidth = buttonContainerRef.current.clientWidth;
      const buttonWidth =
        containerWidth > 0 ? Math.max(220, Math.min(360, Math.floor(containerWidth))) : 320;

      // Clear any prior rendered child elements
      buttonContainerRef.current.innerHTML = '';

      window.google?.accounts.id.renderButton(buttonContainerRef.current, {
        type: 'standard',
        theme: theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: buttonWidth,
      });
    } catch (err: any) {
      console.error('Error rendering Google button:', err);
      onErrorRef.current(err?.message || 'Error rendering Google Sign-In.');
    }
  }, [scriptLoaded, theme, clientId]);

  if (clientMissing) {
    return (
      <div className="w-full p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
        <div className="leading-snug">
          <span className="font-bold">Google Client ID required:</span> Add <code className="bg-black/20 px-1 py-0.5 rounded font-mono text-[10px]">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> to your Vercel / .env file to enable official accounts.google.com login.
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col items-center justify-center my-1 relative min-h-[44px]">
      {/* Official Google Identity Services Render Target */}
      <div
        ref={buttonContainerRef}
        className={`w-full flex justify-center min-h-[40px] transition-opacity ${
          loading ? 'opacity-40 pointer-events-none' : 'opacity-100'
        }`}
      />

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-black/60 backdrop-blur-xs rounded-xl text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          Verifying Google account...
        </div>
      )}
    </div>
  );
};

export const GoogleSignInButton = memo(GoogleSignInButtonInner);
