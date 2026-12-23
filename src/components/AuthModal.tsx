import { logger } from '../lib/logger';
import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  Lock,
  AlertCircle,
  Loader2,
  KeyRound,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { useAuth, useSignIn, useSignUp } from '@clerk/react';
import { CLERK_ENABLED } from '../lib/clerk';
import LegalTermsModal from './LegalTermsModal';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated?: () => void;
  initialMode?: 'signin' | 'signup';
}

function AuthModalInner({
  isOpen,
  onClose,
  onAuthenticated,
  initialMode = 'signin',
}: AuthModalProps) {
  const { isSignedIn } = useAuth();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();

  const [isLogin, setIsLogin] = useState(initialMode === 'signin');
  const [isForgot, setIsForgot] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [pendingVerification, setPendingVerification] = useState<'signup' | 'signin' | null>(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [errorMessage, setErrorMessage] = useState<{
    text: string;
    action?: 'switch_signup' | 'switch_signin';
  } | null>(null);
  const [loading, setLoading] = useState(false);

  // Close automatically once a session exists (e.g. after Google redirect).
  useEffect(() => {
    if (isOpen && isSignedIn) {
      onClose();
      onAuthenticated?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isSignedIn]);

  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  const handleTabSwitch = (loginMode: boolean) => {
    setIsLogin(loginMode);
    setIsForgot(false);
    setResetSent(false);
    setPendingVerification(null);
    setErrorMessage(null);
  };

  const friendly = (err: unknown): { text: string; action?: 'switch_signup' | 'switch_signin' } => {
    const e = err as {
      code?: string;
      longMessage?: string;
      message?: string;
      errors?: { code?: string; longMessage?: string }[];
    } | null;
    const code = e?.code ?? e?.errors?.[0]?.code ?? '';
    const msg = e?.longMessage ?? e?.message ?? (err instanceof Error ? err.message : '');
    if (code === 'form_identifier_not_found' || /no account|not found/i.test(msg)) {
      return {
        text: "You don't have an active account with Creative Nook yet. Please create a new account to get started.",
        action: 'switch_signup',
      };
    }
    if (code === 'form_password_incorrect' || /incorrect|invalid.*password/i.test(msg)) {
      return { text: 'Incorrect password. Please verify and try again.' };
    }
    if (code === 'form_identifier_exists' || /already.*exist/i.test(msg)) {
      return {
        text: 'An account already exists with this email address. Please sign in instead.',
        action: 'switch_signin',
      };
    }
    if (code === 'form_password_pwned' || /weak/i.test(msg)) {
      return {
        text: 'Password is too weak. Please use a stronger password (at least 6 characters).',
      };
    }
    if (code === 'form_email_address_invalid' || /invalid.*email/i.test(msg)) {
      return { text: 'Please enter a valid email address.' };
    }
    return { text: msg || 'Authentication failed. Please try again.' };
  };

  // Core 3: finalize() activates the session created by a completed sign-in/sign-up.
  const activateSession = async (flow: 'signin' | 'signup') => {
    const resource = flow === 'signin' ? signIn : signUp;
    const { error } = await resource.finalize({
      navigate: ({ session, decorateUrl }) => {
        if (session?.currentTask) return;
        const url = decorateUrl('/');
        if (url.startsWith('http')) window.location.href = url;
      },
    });
    if (error) throw error;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);
    try {
      if (isLogin) {
        const { error } = await signIn.password({ emailAddress: email.trim(), password });
        if (error) {
          setErrorMessage(friendly(error));
          return;
        }
        if (signIn.status === 'complete') {
          await activateSession('signin');
          onClose();
          onAuthenticated?.();
        } else if (
          signIn.status === 'needs_client_trust' ||
          signIn.status === 'needs_second_factor'
        ) {
          const emailCodeFactor = signIn.supportedSecondFactors.find(
            (f) => f.strategy === 'email_code',
          );
          if (!emailCodeFactor) {
            setErrorMessage({
              text: 'Additional verification required. Please complete it to continue.',
            });
            return;
          }
          const { error: sendError } = await signIn.mfa.sendEmailCode();
          if (sendError) {
            setErrorMessage(friendly(sendError));
            return;
          }
          setPendingVerification('signin');
        } else {
          setErrorMessage({
            text: 'Additional verification required. Please complete it to continue.',
          });
        }
      } else {
        if (!agreedToTerms) {
          setErrorMessage({ text: 'Please agree to the Terms of Service to create an account.' });
          return;
        }
        const { error } = await signUp.password({ emailAddress: email.trim(), password });
        if (error) {
          setErrorMessage(friendly(error));
          return;
        }
        if (signUp.status === 'complete') {
          await activateSession('signup');
          onClose();
          onAuthenticated?.();
        } else {
          const { error: sendError } = await signUp.verifications.sendEmailCode();
          if (sendError) {
            setErrorMessage(friendly(sendError));
            return;
          }
          setPendingVerification('signup');
        }
      }
    } catch (err) {
      logger.error('Auth error', err);
      setErrorMessage(friendly(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);
    try {
      if (pendingVerification === 'signup') {
        const { error } = await signUp.verifications.verifyEmailCode({ code: verificationCode });
        if (error) {
          setErrorMessage(friendly(error));
          return;
        }
        if (signUp.status === 'complete') {
          await activateSession('signup');
          onClose();
          onAuthenticated?.();
        } else {
          setErrorMessage({
            text: 'Could not verify the code. Please check your inbox and try again.',
          });
        }
      } else if (pendingVerification === 'signin') {
        const { error } = await signIn.mfa.verifyEmailCode({ code: verificationCode });
        if (error) {
          setErrorMessage(friendly(error));
          return;
        }
        if (signIn.status === 'complete') {
          await activateSession('signin');
          onClose();
          onAuthenticated?.();
        } else {
          setErrorMessage({
            text: 'Could not verify the code. Please check your inbox and try again.',
          });
        }
      }
    } catch (err) {
      logger.error('Verification error', err);
      setErrorMessage(friendly(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      const { error } = await signIn.sso({
        strategy: 'oauth_google',
        redirectUrl: '/',
        redirectCallbackUrl: '/sso-callback',
      });
      if (error) {
        setErrorMessage(friendly(error));
        setLoading(false);
      }
    } catch (err) {
      logger.error('Auth flow error', err);
      setErrorMessage(friendly(err));
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setErrorMessage({
        text: 'Please enter your registered email address to receive recovery instructions.',
      });
      return;
    }
    setResetLoading(true);
    setErrorMessage(null);
    try {
      const { error: createError } = await signIn.create({ identifier: email.trim() });
      if (createError) {
        setErrorMessage(friendly(createError));
        return;
      }
      const { error: sendError } = await signIn.resetPasswordEmailCode.sendCode();
      if (sendError) {
        setErrorMessage(friendly(sendError));
        return;
      }
      setResetSent(true);
    } catch (err) {
      logger.error('Password reset error', err);
      setErrorMessage(friendly(err));
    } finally {
      setResetLoading(false);
    }
  };

  const handleResetComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetLoading(true);
    setErrorMessage(null);
    try {
      const { error: verifyError } = await signIn.resetPasswordEmailCode.verifyCode({
        code: resetCode,
      });
      if (verifyError) {
        setErrorMessage(friendly(verifyError));
        return;
      }
      const { error: pwError } = await signIn.resetPasswordEmailCode.submitPassword({
        password: resetNewPassword,
        signOutOfOtherSessions: true,
      });
      if (pwError) {
        setErrorMessage(friendly(pwError));
        return;
      }
      if (signIn.status === 'complete') {
        await activateSession('signin');
        setIsForgot(false);
        setIsLogin(true);
        setResetSent(false);
        onClose();
        onAuthenticated?.();
      } else {
        setErrorMessage({ text: 'Could not reset the password. Please try again.' });
      }
    } catch (err) {
      logger.error('Auth flow error', err);
      setErrorMessage(friendly(err));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-md relative p-6 sm:p-8 shadow-2xl animate-fade-in rounded-sm max-h-[95vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 text-theme-text/70 hover:text-theme-text transition-colors"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {isForgot ? (
          <div className="space-y-5 animate-fade-in">
            <button
              type="button"
              onClick={() => {
                setIsForgot(false);
                setErrorMessage(null);
                setResetSent(false);
              }}
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-theme-text/70 hover:text-theme-accent transition-colors mb-2 font-medium"
            >
              <ArrowLeft size={14} /> Back to Sign In
            </button>

            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-theme-accent/10 text-theme-accent mx-auto mb-2">
              <KeyRound size={22} />
            </div>

            <div className="text-center">
              <h2 className="font-display text-2xl mb-1.5">Recover Password</h2>
              <p className="text-xs sm:text-sm opacity-70 leading-relaxed font-sans">
                Enter your account email below. We'll send an official password reset code directly
                to your inbox.
              </p>
            </div>

            {/* Inline Error Notice */}
            {errorMessage && (
              <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded text-red-400 text-xs flex items-start gap-2.5">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5 text-red-500" />
                <div className="space-y-1.5 flex-1">
                  <p className="leading-relaxed text-red-200">{errorMessage.text}</p>
                  {errorMessage.action === 'switch_signup' && (
                    <button
                      type="button"
                      onClick={() => handleTabSwitch(false)}
                      className="font-semibold underline text-theme-accent hover:opacity-80 block text-xs mt-1"
                    >
                      Create a new account &rarr;
                    </button>
                  )}
                </div>
              </div>
            )}

            {resetSent ? (
              <div className="space-y-4 pt-2">
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded text-emerald-400 text-xs flex items-start gap-3">
                  <CheckCircle2 size={18} className="flex-shrink-0 text-emerald-500 mt-0.5" />
                  <div className="space-y-1 leading-relaxed">
                    <p className="font-semibold text-emerald-300">
                      Password Reset Code Dispatched!
                    </p>
                    <p className="text-emerald-200/90">
                      We've sent a secure reset code to{' '}
                      <strong className="font-mono text-emerald-100">{email}</strong>. Enter the
                      code and your new password below.
                    </p>
                  </div>
                </div>
                <form onSubmit={handleResetComplete} className="space-y-3">
                  <div>
                    <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                      Reset Code
                    </label>
                    <input
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="6-digit code"
                      className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
                      required
                      minLength={6}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-80 transition-opacity mt-2 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {resetLoading && <Loader2 size={14} className="animate-spin" />}
                    {resetLoading ? 'Resetting...' : 'Reset Password'}
                  </button>
                </form>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                    Your Registered Email
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="name@example.com"
                      className="w-full bg-transparent border border-theme-border p-3 pl-10 text-sm focus:outline-none focus:border-theme-accent transition-colors"
                      required
                      autoFocus
                    />
                    <Mail size={16} className="absolute left-3 top-3.5 opacity-50" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={resetLoading || !email.trim()}
                  className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-80 transition-opacity mt-2 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {resetLoading && <Loader2 size={14} className="animate-spin" />}
                  {resetLoading ? 'Sending Reset Code...' : 'Send Reset Code'}
                </button>
              </form>
            )}
          </div>
        ) : pendingVerification !== null ? (
          <div className="space-y-5 animate-fade-in">
            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-theme-accent/10 text-theme-accent mx-auto mb-2">
              <Mail size={22} />
            </div>
            <div className="text-center">
              <h2 className="font-display text-2xl mb-1.5">Verify Your Email</h2>
              <p className="text-xs sm:text-sm opacity-70 leading-relaxed font-sans">
                We've sent a 6-digit verification code to <strong>{email}</strong>. Enter it below
                to{' '}
                {pendingVerification === 'signup' ? 'activate your account' : 'finish signing in'}.
              </p>
            </div>

            {errorMessage && (
              <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded text-red-400 text-xs flex items-start gap-2.5">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5 text-red-500" />
                <p className="leading-relaxed text-red-200">{errorMessage.text}</p>
              </div>
            )}

            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                  Verification Code
                </label>
                <input
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors text-center tracking-[0.5em]"
                  required
                  autoFocus
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-80 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading && <Loader2 size={14} className="animate-spin" />}
                {loading
                  ? 'Verifying...'
                  : pendingVerification === 'signup'
                    ? 'Verify & Create Account'
                    : 'Verify & Sign In'}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Tab Selector */}
            <div className="flex border-b border-theme-border mb-6">
              <button
                type="button"
                onClick={() => handleTabSwitch(true)}
                className={`flex-1 pb-3 text-xs uppercase tracking-widest font-bold transition-all border-b-2 ${
                  isLogin
                    ? 'border-theme-accent text-theme-text'
                    : 'border-transparent text-theme-text/40 hover:text-theme-text/70'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => handleTabSwitch(false)}
                className={`flex-1 pb-3 text-xs uppercase tracking-widest font-bold transition-all border-b-2 ${
                  !isLogin
                    ? 'border-theme-accent text-theme-text'
                    : 'border-transparent text-theme-text/40 hover:text-theme-text/70'
                }`}
              >
                Create Account
              </button>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl mb-1 text-center">
              {isLogin ? 'Welcome Back' : 'Join Creative Nook'}
            </h2>
            <p className="text-center text-xs sm:text-sm opacity-70 mb-6 font-sans">
              {isLogin
                ? 'Sign in to access your curated collection & orders.'
                : 'Create an account to discover & purchase unique art.'}
            </p>

            {/* Inline Error Notice */}
            {errorMessage && (
              <div className="mb-5 p-3.5 bg-red-500/10 border border-red-500/30 rounded text-red-400 text-xs flex items-start gap-2.5">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5 text-red-500" />
                <div className="space-y-2 flex-1">
                  <p className="leading-relaxed text-red-200">{errorMessage.text}</p>
                  {errorMessage.action === 'switch_signup' && (
                    <button
                      type="button"
                      onClick={() => handleTabSwitch(false)}
                      className="font-semibold underline text-theme-accent hover:opacity-80 block text-xs mt-1"
                    >
                      Create a new account &rarr;
                    </button>
                  )}
                  {errorMessage.action === 'switch_signin' && (
                    <button
                      type="button"
                      onClick={() => handleTabSwitch(true)}
                      className="font-bold underline text-theme-accent hover:opacity-80 block text-xs"
                    >
                      Click here to switch to Sign In &rarr;
                    </button>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 mb-6">
              <div>
                <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                  Email Address
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="name@example.com"
                    className="w-full bg-transparent border border-theme-border p-3 pl-10 text-sm focus:outline-none focus:border-theme-accent transition-colors"
                    required
                  />
                  <Mail size={16} className="absolute left-3 top-3.5 opacity-50" />
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs uppercase tracking-wider opacity-70">
                    Password
                  </label>
                  {isLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgot(true);
                        setErrorMessage(null);
                        setResetSent(false);
                      }}
                      className="text-[11px] text-theme-accent hover:underline font-medium tracking-wide transition-colors"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={isLogin ? 'Enter your password' : 'At least 6 characters'}
                    className="w-full bg-transparent border border-theme-border p-3 pl-10 text-sm focus:outline-none focus:border-theme-accent transition-colors"
                    required
                    minLength={6}
                  />
                  <Lock size={16} className="absolute left-3 top-3.5 opacity-50" />
                </div>
              </div>

              {!isLogin && (
                <div className="flex items-start gap-3 mt-4">
                  <input
                    type="checkbox"
                    id="buyerTerms"
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    className="mt-1 accent-theme-accent"
                    required
                  />
                  <label htmlFor="buyerTerms" className="text-xs opacity-80 leading-relaxed">
                    I Agree to the{' '}
                    <button
                      type="button"
                      onClick={() => setShowTerms(true)}
                      className="text-theme-accent font-bold hover:underline"
                    >
                      Terms of Service
                    </button>
                    . I understand my consent timestamp and IP address will be recorded for legal
                    validity under Section 10A of the IT Act, 2000.
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || (!isLogin && !agreedToTerms)}
                className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-80 transition-opacity mt-2 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading && <Loader2 size={14} className="animate-spin" />}
                {isLogin
                  ? loading
                    ? 'Signing In...'
                    : 'Sign In'
                  : loading
                    ? 'Creating Account...'
                    : 'Create Account'}
              </button>
            </form>

            <div className="relative flex items-center justify-center my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-theme-border"></div>
              </div>
              <span className="relative bg-theme-card px-4 text-xs uppercase tracking-widest opacity-50">
                or continue with
              </span>
            </div>

            <button
              onClick={handleGoogleAuth}
              disabled={loading}
              className="w-full border border-theme-border bg-transparent text-theme-text px-6 py-3 text-xs uppercase tracking-widest hover:bg-theme-border/50 transition-colors flex items-center justify-center gap-3 disabled:opacity-50"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Google
            </button>

            <p className="text-center text-xs opacity-70 mt-8">
              {isLogin ? "Don't have an account? " : 'Already have an account? '}
              <button
                type="button"
                onClick={() => handleTabSwitch(!isLogin)}
                className="text-theme-accent hover:underline uppercase tracking-wider ml-1 font-bold"
              >
                {isLogin ? 'Create Account' : 'Sign In'}
              </button>
            </p>
          </>
        )}
      </div>
      {showTerms && <LegalTermsModal type="buyer" onClose={() => setShowTerms(false)} />}
    </div>
  );
}

/** Sign-in / sign-up / password-recovery modal built on Clerk Core 3 flows. */
export default function AuthModal(props: AuthModalProps) {
  if (!CLERK_ENABLED) {
    if (!props.isOpen) return null;
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="bg-theme-card border border-theme-border w-full max-w-md relative p-8 shadow-2xl animate-fade-in rounded-sm text-center">
          <button
            onClick={props.onClose}
            className="absolute top-4 right-4 text-theme-text/70 hover:text-theme-text"
          >
            <X size={20} />
          </button>
          <h2 className="font-display text-2xl mb-2">Authentication Not Configured</h2>
          <p className="text-sm opacity-70 leading-relaxed">
            Set <code className="font-mono text-xs">VITE_CLERK_PUBLISHABLE_KEY</code> (frontend) and{' '}
            <code className="font-mono text-xs">CLERK_SECRET_KEY</code> (Worker) to enable sign-in.
          </p>
        </div>
      </div>
    );
  }
  return <AuthModalInner {...props} />;
}
