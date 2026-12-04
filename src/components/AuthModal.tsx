import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, ExternalLink, Lock, Mail, X } from 'lucide-react';
import { auth, firebaseProjectId, googleProvider } from '../lib/firebase';
import { INDIA_CITIES, type UserRole } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthSuccess: (extra?: { displayName?: string; role?: UserRole; city?: string }) => void;
}

type AuthTab = 'signin' | 'signup' | 'reset';

export function AuthModal({ open, onClose, onAuthSuccess }: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('founder');
  const [city, setCity] = useState<string>('Bengaluru');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [providerDisabled, setProviderDisabled] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  if (!open) return null;

  function mapFirebaseError(err: unknown): string {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      setProviderDisabled(true);
      return 'Email/Password sign-in is not yet enabled in your Firebase Console.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password. Double-check your credentials or create an account.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters long.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google sign-in popup was closed before completing.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment before trying again.';
    }
    return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }

  async function handleGoogleSignIn() {
    setBusy(true);
    setError('');
    setProviderDisabled(false);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthSuccess();
      onClose();
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setProviderDisabled(false);
    setResetSent(false);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Enter your email address.');
      return;
    }

    setBusy(true);
    try {
      if (tab === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setResetSent(true);
      } else if (tab === 'signin') {
        if (password.length < 6) {
          setError('Enter your password (at least 6 characters).');
          setBusy(false);
          return;
        }
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onAuthSuccess();
        onClose();
      } else {
        if (displayName.trim().length < 2) {
          setError('Enter your full name (at least 2 characters).');
          setBusy(false);
          return;
        }
        if (password.length < 6) {
          setError('Choose a password with at least 6 characters.');
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: displayName.trim() });
        onAuthSuccess({ displayName: displayName.trim(), role, city });
        onClose();
      }
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="vp-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="vp-modal relative w-full max-w-md bg-[#16161A] border border-white/10 rounded-xl p-6 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 p-2 text-[#A19C96] hover:text-[#F7F3EE] rounded-lg hover:bg-white/5 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mb-5">
          <h2 id="auth-modal-title" className="text-xl font-bold text-[#F7F3EE]">
            {tab === 'signin'
              ? 'Sign in to VenturePulse'
              : tab === 'signup'
                ? 'Create your account'
                : 'Reset your password'}
          </h2>
          <p className="text-sm text-[#A19C96] mt-1">
            Submit ideas, unlock NDA-protected vaults, and message founders directly.
          </p>
        </div>

        {/* Mode switch */}
        <div className="flex items-center gap-1 p-1 bg-[#0E0E10] rounded-lg mb-5">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setError('');
              setResetSent(false);
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'signin'
                ? 'bg-[#202026] text-[#F7F3EE]'
                : 'text-[#A19C96] hover:text-[#F7F3EE]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('signup');
              setError('');
              setResetSent(false);
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'signup'
                ? 'bg-[#202026] text-[#F7F3EE]'
                : 'text-[#A19C96] hover:text-[#F7F3EE]'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Google One-Click */}
        {tab !== 'reset' && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg bg-[#F7F3EE] text-[#0A0A0C] text-sm font-semibold hover:bg-white transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.39 14.33a7.2 7.2 0 0 1 0-4.66V6.58H1.39a12 12 0 0 0 0 10.84l4-3.09Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.58l4 3.09A7.17 7.17 0 0 1 12 4.75Z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="flex items-center gap-3 my-4 text-xs text-[#78716C]">
              <div className="h-px flex-1 bg-white/10" />
              <span>or with email</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Full name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Email address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                placeholder="you@company.in"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                required
              />
            </div>
          </div>

          {tab !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#D6D3CE]">Password</label>
                {tab === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('reset');
                      setError('');
                    }}
                    className="text-xs text-[#DC4A50] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  placeholder="Min. 6 characters"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                  required
                />
              </div>
            </div>
          )}

          {tab === 'signup' && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Primary role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                >
                  <option value="founder">Founder</option>
                  <option value="investor">Investor / Angel</option>
                  <option value="collaborator">Collaborator</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">India hub</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                >
                  {INDIA_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-[#F87171]/10 border border-[#F87171]/30 text-xs text-[#FCA5A5] space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
                <span>{error}</span>
              </div>
              {providerDisabled && (
                <div className="pl-6 text-[#D6D3CE] space-y-1">
                  <p className="font-medium text-[#F7F3EE]">Quick 1-time Firebase Console step:</p>
                  <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-[#A19C96]">
                    <li>Open Authentication → Sign-in method</li>
                    <li>Click Add new provider → Email/Password</li>
                    <li>Toggle Enable on and Save (or use Google above now)</li>
                  </ol>
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#DC4A50] hover:underline pt-0.5"
                  >
                    Open Firebase Console
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          {resetSent && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-[#34D399]/10 border border-[#34D399]/30 text-xs text-[#6EE7B7]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Password reset email sent. Check your inbox (and spam folder).</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-lg bg-[#9E161E] text-[#F7F3EE] text-sm font-semibold hover:bg-[#B91C22] transition-colors disabled:opacity-60"
          >
            {busy
              ? 'Please wait…'
              : tab === 'signin'
                ? 'Sign in with email'
                : tab === 'signup'
                  ? 'Create account'
                  : 'Send reset link'}
          </button>

          {tab === 'reset' && (
            <button
              type="button"
              onClick={() => {
                setTab('signin');
                setResetSent(false);
                setError('');
              }}
              className="w-full py-2 text-xs text-[#A19C96] hover:text-[#F7F3EE]"
            >
              Back to Sign In
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
