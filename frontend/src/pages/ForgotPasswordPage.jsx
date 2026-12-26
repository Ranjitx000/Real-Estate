import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, Lock, Hash, AlertCircle, ArrowRight, ShieldCheck, CheckCircle2, RotateCcw, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BackButton from '../component/BackButton';

const ForgotPasswordPage = () => {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const { forgotPassword, resetPassword } = useAuth();
  const navigate = useNavigate();

  const handleRequestOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      await forgotPassword(email.trim());
      setSuccess(`6-digit OTP sent to ${email}. Please check your inbox.`);
      setStep(2);
    } catch (err) {
      setError(err.message || 'Failed to send OTP to this email.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    
    setIsLoading(true);
    setError(null);

    try {
      await resetPassword(email.trim(), otp.trim(), newPassword);
      setSuccess('🎉 Password reset successfully! Redirecting you to login...');
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.message || 'Failed to reset password. Invalid or expired OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="max-w-7xl sm:px-6 mt-8 mx-auto mb-12 px-4 flex flex-col justify-center items-center min-h-[70vh]">
      <div className="w-full max-w-md mb-4 self-center">
        <BackButton label="Back to Sign In" fallback="/login" />
      </div>

      <div className="w-full max-w-md relative overflow-hidden shadow-xl shadow-slate-200/50 dark:shadow-[0px_0px_0px_1px_rgba(255,255,255,0.08),0px_12px_36px_-12px_rgba(0,0,0,0.7)] bg-white dark:bg-black/85 border border-slate-200 dark:border-white/10 rounded-3xl sm:rounded-[32px] backdrop-blur-2xl p-5 sm:p-9 transition-colors">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-slate-100/50 via-transparent to-transparent dark:from-white/10 dark:via-white/5 dark:to-transparent" />
        </div>

        <div className="relative">
          <div className="text-center mb-6">
            <div className="mx-auto w-12 h-12 bg-slate-100 border border-slate-300 dark:bg-white/5 dark:border-white/10 rounded-full flex items-center justify-center mb-3 text-indigo-600 dark:text-indigo-400 shadow-inner">
              <ShieldCheck className="w-6 h-6 stroke-[2]" />
            </div>
            <h1 className="text-2xl text-slate-900 dark:text-white font-geist tracking-tight font-bold">
              {step === 1 ? 'Reset Password via Email' : 'Enter Verification Code'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-neutral-400 font-geist mt-1 max-w-xs mx-auto font-medium">
              {step === 1 ? (
                'Enter your registered email address to receive a 6-digit security OTP.'
              ) : (
                <span>
                  Enter the code sent to <span className="text-slate-900 dark:text-white font-bold">{email}</span>.
                  {' '}
                  <button
                    type="button"
                    onClick={() => { setStep(1); setError(null); setSuccess(null); }}
                    className="text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 underline underline-offset-2 ml-1 cursor-pointer font-semibold"
                  >
                    Change
                  </button>
                </span>
              )}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 mb-4 bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/25 rounded-2xl text-xs text-rose-800 dark:text-rose-300 font-geist animate-fadeIn">
              <AlertCircle className="w-4 h-4 stroke-[2] mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <span className="font-medium leading-relaxed">{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2.5 p-3.5 mb-4 bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/25 rounded-2xl text-xs text-emerald-800 dark:text-emerald-300 font-geist animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 stroke-[2] mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="font-medium leading-relaxed">{success}</span>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-indigo-500 font-medium transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 disabled:opacity-50 px-4 py-3 text-sm font-geist font-semibold tracking-tight transition-all cursor-pointer shadow-md"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>Sending Email OTP...</span>
                  </>
                ) : (
                  <>
                    <span>Send Email OTP</span>
                    <ArrowRight className="w-4 h-4 stroke-[2]" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">
                  <label>6-Digit Email OTP</label>
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={isLoading}
                    className="text-[11px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    <RotateCcw className="w-3 h-3" /> Resend Code
                  </button>
                </div>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-indigo-500 font-mono tracking-widest text-center font-bold transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-indigo-500 font-medium transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-white/40 dark:hover:text-white/80 transition-colors focus:outline-none cursor-pointer p-1"
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4 stroke-[2]" />
                    ) : (
                      <Eye className="w-4 h-4 stroke-[2]" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">Confirm New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-indigo-500 font-medium transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-white/40 dark:hover:text-white/80 transition-colors focus:outline-none cursor-pointer p-1"
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4 stroke-[2]" />
                    ) : (
                      <Eye className="w-4 h-4 stroke-[2]" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 disabled:opacity-50 px-4 py-3 text-sm font-geist font-semibold tracking-tight transition-all cursor-pointer shadow-md"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>Resetting Password...</span>
                  </>
                ) : (
                  <>
                    <span>Reset Password</span>
                    <ArrowRight className="w-4 h-4 stroke-[2]" />
                  </>
                )}
              </button>
            </form>
          )}

          <p className="mt-8 text-center text-xs text-slate-600 dark:text-neutral-400 font-geist font-medium">
            Remember your password?{' '}
            <Link to="/login" className="text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:underline transition-colors font-semibold ml-1">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
};

export default ForgotPasswordPage;