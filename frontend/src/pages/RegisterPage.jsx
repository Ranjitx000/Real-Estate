import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { 
  UserPlus, 
  Mail, 
  Lock, 
  User, 
  Shield, 
  AlertCircle, 
  ArrowRight, 
  ArrowLeft, 
  Phone, 
  Eye, 
  EyeOff, 
  CheckCircle2, 
  RotateCcw, 
  KeyRound,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BackButton from '../component/BackButton';

const RegisterPage = () => {
  const [searchParams] = useSearchParams();
  const initialStep = searchParams.get('step') === 'verify' ? 'verify' : 'register';
  const initialEmail = searchParams.get('email') || '';
  const initialRole = searchParams.get('role') || 'user';

  const [step, setStep] = useState(initialStep); // 'register' | 'verify'
  const [formData, setFormData] = useState({
    name: '',
    email: initialEmail,
    phone: '',
    password: '',
    role: initialRole,
  });

  const [registeredEmail, setRegisteredEmail] = useState(initialEmail);
  const [registeredRole, setRegisteredRole] = useState(initialRole);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const inputRefs = useRef([]);

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(60);
  const [isResending, setIsResending] = useState(false);

  const { register, verifyOtp, resendVerificationOtp } = useAuth();
  const navigate = useNavigate();

  // Handle countdown timer for resend OTP
  useEffect(() => {
    let timer;
    if (step === 'verify' && resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, resendCooldown]);

  // Focus first OTP input when entering verify step
  useEffect(() => {
    if (step === 'verify' && inputRefs.current[0]) {
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 100);
    }
  }, [step]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // 1. Submit Registration Details
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    const emailTrimmed = formData.email.trim().toLowerCase();

    try {
      const res = await register({
        ...formData,
        email: emailTrimmed,
      });

      setRegisteredEmail(emailTrimmed);
      setRegisteredRole(formData.role);
      setStep('verify');
      setResendCooldown(60);
      setSuccess(res.message || `A 6-digit verification code has been sent to ${emailTrimmed}.`);
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your information and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Handle 6-digit OTP input changes
  const handleOtpChange = (index, value) => {
    const char = value.slice(-1);
    if (char && !/^\d$/.test(char)) return; // Only allow digits

    const newOtp = [...otpDigits];
    newOtp[index] = char;
    setOtpDigits(newOtp);

    // Auto-advance to next input if digit entered
    if (char && index < 5 && inputRefs.current[index + 1]) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').trim();
    if (/^\d{6}$/.test(pastedData)) {
      const digits = pastedData.split('');
      setOtpDigits(digits);
      inputRefs.current[5]?.focus();
    }
  };

  // 3. Submit OTP to Verify Account
  const handleVerifySubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const otpCode = otpDigits.join('');

    if (otpCode.length !== 6) {
      setError('Please enter the complete 6-digit verification code.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await verifyOtp(registeredEmail, otpCode);
      setSuccess('🎉 Email verified successfully! Activating your account...');

      // Redirect based on role
      setTimeout(() => {
        if (res.user?.role === 'agent' || registeredRole === 'agent') {
          navigate('/agent-panel');
        } else {
          navigate('/');
        }
      }, 1500);
    } catch (err) {
      setError(err.message || 'Verification failed. Please check your code or request a new one.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Resend OTP
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isResending) return;

    setIsResending(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await resendVerificationOtp(registeredEmail);
      setSuccess(res.message || `A fresh verification code was sent to ${registeredEmail}.`);
      setResendCooldown(60);
      setOtpDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(err.message || 'Failed to resend code. Please try again later.');
    } finally {
      setIsResending(false);
    }
  };

  const RoleOption = ({ value, label, description, icon }) => (
    <div 
      onClick={() => handleChange({ target: { name: 'role', value } })}
      className={`relative flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
        formData.role === value 
          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 dark:bg-emerald-500/10 dark:border-emerald-500/50 dark:text-emerald-100 shadow-sm' 
          : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100 dark:bg-black/30 dark:border-white/10 dark:text-neutral-300 dark:hover:bg-white/5'
      }`}
    >
      <div className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
        formData.role === value ? 'border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400' : 'border-slate-400 dark:border-white/30'
      }`}>
        {formData.role === value && <div className="w-1.5 h-1.5 rounded-full bg-white dark:bg-neutral-900" />}
      </div>
      <div>
        <p className="text-sm font-semibold font-geist flex items-center gap-1.5">
          {icon} {label}
        </p>
        <p className="text-[11px] font-geist opacity-80 mt-0.5 leading-snug">{description}</p>
      </div>
    </div>
  );

  return (
    <section className="max-w-7xl sm:px-6 mt-6 sm:mt-10 mx-auto mb-10 px-4 flex flex-col justify-center items-center min-h-[75vh]">
      <div className="w-full max-w-lg mb-4 flex justify-start">
        <BackButton label="Back to Home" fallback="/" />
      </div>

      <div className="w-full max-w-lg relative overflow-hidden shadow-xl shadow-slate-200/50 dark:shadow-[0px_0px_0px_1px_rgba(255,255,255,0.08),0px_12px_36px_-12px_rgba(0,0,0,0.7)] bg-white dark:bg-black/85 border border-slate-200 dark:border-white/10 rounded-3xl sm:rounded-[32px] backdrop-blur-2xl p-5 sm:p-9 transition-colors">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-slate-100/50 via-transparent to-transparent dark:from-white/10 dark:via-white/5 dark:to-transparent" />
        </div>

        <div className="relative">
          {/* Header Banner */}
          <div className="text-center mb-6">
            <div className={`mx-auto w-13 h-13 rounded-2xl flex items-center justify-center mb-3 shadow-inner border transition-all ${
              step === 'verify' 
                ? (registeredRole === 'agent' 
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-400' 
                    : 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-500/10 dark:border-indigo-500/30 dark:text-indigo-400')
                : 'bg-slate-100 border-slate-300 text-slate-800 dark:bg-white/5 dark:border-white/10 dark:text-neutral-100'
            }`}>
              {step === 'verify' ? (
                <KeyRound className="w-6 h-6 stroke-[2]" />
              ) : (
                <UserPlus className="w-6 h-6 stroke-[2]" />
              )}
            </div>

            <h1 className="text-2xl text-slate-900 dark:text-white font-geist tracking-tight font-bold">
              {step === 'verify' ? 'Verify Your Email' : 'Create an Account'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-neutral-400 font-geist mt-1.5 max-w-sm mx-auto font-medium">
              {step === 'verify' ? (
                <span>
                  We've sent a 6-digit validation code to{' '}
                  <span className="text-slate-900 dark:text-white font-bold">{registeredEmail}</span>.
                </span>
              ) : (
                'Join EstateVault as a buyer, renter, or real estate agent'
              )}
            </p>
          </div>

          {/* Feedback Alerts */}
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 mb-5 bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/25 rounded-2xl text-xs text-rose-800 dark:text-rose-300 font-geist animate-fadeIn">
              <AlertCircle className="w-4 h-4 stroke-[2] mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <span className="leading-relaxed font-medium">{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2.5 p-3.5 mb-5 bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/25 rounded-2xl text-xs text-emerald-800 dark:text-emerald-300 font-geist animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 stroke-[2] mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="leading-relaxed font-medium">{success}</span>
            </div>
          )}

          {/* STEP 1: Registration Form */}
          {step === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                    <input
                      type="text"
                      name="name"
                      required
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="John Doe"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-emerald-500/60 font-medium transition-all"
                    />
                  </div>
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                    <input
                      type="email"
                      name="email"
                      required
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="name@example.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-emerald-500/60 font-medium transition-all"
                    />
                  </div>
                </div>

                {/* Phone */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">Phone Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                    <input
                      type="tel"
                      name="phone"
                      required
                      value={formData.phone}
                      onChange={handleChange}
                      placeholder="+91 98765 43210"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-emerald-500/60 font-medium transition-all"
                    />
                  </div>
                </div>

                {/* Password */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-white/50 stroke-[2]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      required
                      minLength={6}
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="At least 6 characters"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-slate-50 text-slate-900 placeholder-slate-400 border border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 dark:bg-black/40 dark:text-white dark:placeholder-white/30 dark:border-white/10 dark:focus:border-emerald-500/60 font-medium transition-all"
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
              </div>

              {/* Role Selector */}
              <div className="space-y-2 pt-2">
                <label className="text-xs text-slate-800 dark:text-neutral-200 font-geist font-semibold">I am joining as:</label>
                <div className="grid sm:grid-cols-2 gap-3">
                  <RoleOption 
                    value="user" 
                    label="Buyer / Renter" 
                    description="Explore & tour properties to buy or lease"
                    icon={<User className="w-3.5 h-3.5 stroke-[2]" />}
                  />
                  <RoleOption 
                    value="agent" 
                    label="Real Estate Agent" 
                    description="List properties, receive leads & manage clients"
                    icon={<Shield className="w-3.5 h-3.5 stroke-[2]" />}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-transparent bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 disabled:opacity-50 px-4 py-3 text-sm font-geist font-semibold tracking-tight transition-all cursor-pointer shadow-md"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>Sending Verification Code...</span>
                  </>
                ) : (
                  <>
                    <span>Continue to Email Verification</span>
                    <ArrowRight className="w-4 h-4 stroke-[2]" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 2: Email OTP Verification */}
          {step === 'verify' && (
            <div className="space-y-6">
              {/* Role badge */}
              <div className="flex justify-center">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                  registeredRole === 'agent' 
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300' 
                    : 'bg-indigo-50 border-indigo-300 text-indigo-800 dark:bg-indigo-500/10 dark:border-indigo-500/30 dark:text-indigo-300'
                }`}>
                  <Sparkles className="w-3 h-3" />
                  {registeredRole === 'agent' ? 'Agent Account Verification' : 'User Account Verification'}
                </span>
              </div>

              {/* 6 Digit Inputs */}
              <div className="space-y-3">
                <label className="block text-center text-xs font-semibold text-slate-700 dark:text-neutral-300 font-geist">
                  Enter the 6-digit code sent to your email
                </label>

                <div className="flex justify-center items-center gap-1.5 sm:gap-3" onPaste={handlePaste}>
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => (inputRefs.current[idx] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(idx, e)}
                      className={`w-9 h-11 min-[380px]:w-11 min-[380px]:h-13 sm:w-12 sm:h-14 text-center text-lg sm:text-2xl font-mono font-bold rounded-xl border transition-all focus:outline-none ${
                        digit 
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-400/80 dark:bg-emerald-500/10 dark:text-emerald-200 shadow-sm' 
                          : 'border-slate-300 bg-slate-50 text-slate-900 focus:border-indigo-600 dark:border-white/15 dark:bg-black/40 dark:text-white dark:focus:border-white/40'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={handleVerifySubmit}
                  disabled={isLoading || otpDigits.join('').length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 disabled:opacity-40 px-4 py-3 text-sm font-geist font-semibold tracking-tight transition-all cursor-pointer shadow-md"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      <span>Verifying Code...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify & Activate Account</span>
                      <CheckCircle2 className="w-4 h-4 stroke-[2]" />
                    </>
                  )}
                </button>

                {/* Resend & Edit Email Controls */}
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-neutral-400 pt-2 px-1 font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('register');
                      setError(null);
                      setSuccess(null);
                    }}
                    className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Edit details</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || isResending}
                    className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      resendCooldown > 0 
                        ? 'text-slate-400 dark:text-neutral-500 cursor-not-allowed' 
                        : 'text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline underline-offset-2 font-semibold'
                    }`}
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                    {resendCooldown > 0 ? (
                      <span>Resend OTP ({resendCooldown}s)</span>
                    ) : (
                      <span>Resend OTP Code</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <p className="mt-8 text-center text-xs text-slate-600 dark:text-neutral-400 font-geist font-medium">
            Already have a verified account?{' '}
            <Link to="/login" className="text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:underline transition-colors font-semibold ml-1">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
};

export default RegisterPage;