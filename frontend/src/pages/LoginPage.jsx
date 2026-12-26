import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { LogIn, Mail, Lock, AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BackButton from '../component/BackButton';

const LoginPage = () => {
  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError]             = useState(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);
  const [isLoading, setIsLoading]     = useState(false);

  const { login }  = useAuth();
  const navigate   = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setUnverifiedEmail(null);

    try {
      await login(email.trim().toLowerCase(), password);
      setTimeout(() => navigate('/'), 100);
    } catch (err) {
      setError(err.message || 'Failed to login. Please check your credentials.');
      if (err.data && err.data.isVerified === false) {
        setUnverifiedEmail(err.data.email || email.trim().toLowerCase());
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="max-w-7xl sm:px-6 mt-6 sm:mt-10 mx-auto mb-10 px-4 flex flex-col justify-center items-center min-h-[70vh]">
      <div className="w-full max-w-md mb-4 flex justify-start">
        <BackButton label="Back to Home" fallback="/" />
      </div>

      {/* Login Card */}
      <div className="w-full max-w-md relative overflow-hidden shadow-xl shadow-slate-200/50 dark:shadow-[0px_0px_0px_1px_rgba(255,255,255,0.06),0px_1px_1px_-0.5px_rgba(0,0,0,0.3),0px_12px_24px_-12px_rgba(0,0,0,0.5)] bg-white dark:bg-black/85 border border-slate-200 dark:border-white/10 rounded-3xl sm:rounded-[28px] backdrop-blur-xl p-5 sm:p-9 transition-colors">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-slate-100/50 via-transparent to-transparent dark:from-white/10 dark:via-white/5 dark:to-transparent" />
        </div>

        <div className="relative">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="mx-auto w-12 h-12 bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-full flex items-center justify-center mb-4 text-slate-800 dark:text-neutral-100 shadow-sm">
              <LogIn className="w-5 h-5 stroke-[2]" />
            </div>
            <h1 className="text-2xl text-slate-900 dark:text-white font-geist tracking-tight font-bold">
              Welcome back
            </h1>
            <p className="text-sm text-slate-600 dark:text-neutral-400 font-geist mt-1.5 font-medium">
              Sign in to manage your properties and preferences
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex flex-col gap-2 p-3.5 bg-rose-50 border border-rose-200 dark:bg-red-500/10 dark:border-red-500/20 rounded-xl text-xs text-rose-800 dark:text-red-300 font-geist animate-fadeIn">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 stroke-[2] shrink-0 text-rose-600 dark:text-red-400" />
                  <span className="font-medium leading-relaxed">{error}</span>
                </div>
                {unverifiedEmail && (
                  <Link
                    to={`/register?step=verify&email=${encodeURIComponent(unverifiedEmail)}`}
                    className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 font-semibold underline underline-offset-2 mt-1 self-start"
                  >
                    Enter Email OTP to Verify Account <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}

            {/* Email Field */}
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-800 dark:text-neutral-200 font-geist">
                Email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:bg-black/40 dark:text-white dark:placeholder-white/40 dark:border-white/15 dark:focus:border-white/30 dark:focus:ring-white/10 font-medium transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label htmlFor="login-password" className="text-xs font-semibold text-slate-800 dark:text-neutral-200 font-geist">
                  Password
                </label>
                <Link 
                  to="/forgot-password" 
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-geist transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:bg-black/40 dark:text-white dark:placeholder-white/40 dark:border-white/15 dark:focus:border-white/30 dark:focus:ring-white/10 font-medium transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-white/40 dark:hover:text-white/80 transition-colors focus:outline-none cursor-pointer p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4 stroke-[2]" />
                  ) : (
                    <Eye className="w-4 h-4 stroke-[2]" />
                  )}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-100 disabled:opacity-50 px-4 py-3 text-sm font-geist font-semibold tracking-tight transition-all cursor-pointer shadow-md"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="w-4 h-4 stroke-[2]" />
                </>
              )}
            </button>
          </form>

          {/* Footer Link */}
          <p className="mt-8 text-center text-xs text-slate-600 dark:text-neutral-400 font-geist font-medium">
            Don't have an account?{' '}
            <Link 
              to="/register" 
              className="text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-300 font-semibold underline underline-offset-2 transition-colors ml-1"
            >
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
};

export default LoginPage;