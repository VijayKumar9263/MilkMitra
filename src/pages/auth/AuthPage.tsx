import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, Store, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { isValidIndianMobile } from '@/utils/sharing';

const phoneLoginSchema = z.object({
  mobileNumber: z
    .string()
    .trim()
    .refine(isValidIndianMobile, 'Enter a valid 10-digit Indian mobile number (starts with 6–9)'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name must be at least 2 characters'),
  ownerName: z.string().trim().min(2, 'Owner name must be at least 2 characters'),
  mobileNumber: z
    .string()
    .trim()
    .refine(isValidIndianMobile, 'Enter a valid 10-digit Indian mobile number (starts with 6–9)'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type PhoneLoginValues = z.infer<typeof phoneLoginSchema>;
type AdminLoginValues = z.infer<typeof adminLoginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid mobile number or password. Please check and try again.';
    case 'auth/email-already-in-use':
      return 'This mobile number is already registered. Please sign in instead.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    default:
      return (err as Error)?.message || 'Authentication failed. Please try again.';
  }
}

interface NotchedFieldProps {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}

/**
 * Pill input wrapper with label notched on the top border.
 * When clicked/focused, the top notched label hides smoothly so the dim placeholder is cleanly visible.
 */
const NotchedField: React.FC<NotchedFieldProps> = ({ label, required, error, children }) => (
  <div>
    <div className="relative group">
      <span className="pointer-events-none absolute -top-2.5 left-5 z-10 bg-white px-2 text-xs font-semibold text-[#17231F] transition-all duration-150 group-focus-within:opacity-0 group-focus-within:-translate-y-0.5">
        {label}
        {required && <span className="text-[#DC2626] ml-0.5">*</span>}
      </span>
      {children}
    </div>
    {error && <p className="mt-1.5 pl-4 text-xs text-[#DC2626]">{error}</p>}
  </div>
);

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const { signIn, signUpVendor } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const phoneLoginForm = useForm<PhoneLoginValues>({
    resolver: zodResolver(phoneLoginSchema),
    defaultValues: { mobileNumber: '', password: '' },
  });

  const adminLoginForm = useForm<AdminLoginValues>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      businessName: '',
      ownerName: '',
      mobileNumber: '',
      password: '',
    },
  });

  const handlePhoneLogin = async (values: PhoneLoginValues) => {
    try {
      await signIn(values.mobileNumber, values.password);
      showToast('Welcome back to Milk Mitra!', 'success');
    } catch (err) {
      showToast(friendlyAuthError(err), 'error');
    }
  };

  const handleAdminLogin = async (values: AdminLoginValues) => {
    try {
      await signIn(values.email, values.password);
      showToast('Signed in successfully!', 'success');
    } catch (err) {
      showToast(friendlyAuthError(err), 'error');
    }
  };

  const handleRegister = async (values: RegisterValues) => {
    try {
      await signUpVendor(values);
      showToast('Account created! Complete your quick setup.', 'success');
      navigate('/onboarding', { replace: true });
    } catch (err) {
      showToast(friendlyAuthError(err), 'error');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F6] md:items-center md:justify-center md:p-6">
      <div className="flex-1 md:flex-none w-full md:max-w-[440px] flex flex-col bg-white md:rounded-3xl md:shadow-xl md:border md:border-[#E2E8F0] overflow-hidden">
        {/* TOP HALF: Farm Background with slight translucent white overlay & Mascot + Slogan strictly in the blue sky */}
        <div className="relative w-full h-[340px] sm:h-[365px] shrink-0 overflow-hidden bg-[#87CEFA]">
          <img
            src="/icons/Background_image.png"
            alt="Green farm meadow"
            className="absolute inset-0 w-full h-full object-cover object-[50%_88%]"
          />
          {/* Subtle semi-transparent white overlay to lift logo/slogan visibility without obscuring the background */}
          <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-white/20 to-white/10 pointer-events-none" />

          {/* Mascot Logo + Title + Slogan placed cleanly in the upper blue sky above the cow */}
          <div className="relative z-10 flex flex-col items-center text-center pt-4 px-4">
            <img
              src="/icons/MilkMitra_Cow_Mascot.png"
              alt="Milk Mitra Mascot"
              className="w-16 h-16 object-contain drop-shadow-md"
            />
            <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-[#17231F] drop-shadow-[0_1px_3px_rgba(255,255,255,0.95)]">
              Milk <span className="text-[#087F5B]">Mitra</span>
            </h1>
            <p className="text-xs font-semibold text-[#17231F]/90 drop-shadow-[0_1px_3px_rgba(255,255,255,0.95)]">
              Doodh ka hisab, ab aur bhi aasan !
            </p>
          </div>
        </div>

        {/* BOTTOM HALF: Lifted 3D white card overlapping from bottom */}
        <div className="relative z-20 -mt-7 flex-1 bg-white rounded-t-[30px] border-t border-white px-6 pt-7 pb-8 shadow-[0_-16px_34px_-4px_rgba(15,23,42,0.26),0_-4px_12px_rgba(15,23,42,0.10)]">
          {mode === 'login' && (
            <form
              onSubmit={phoneLoginForm.handleSubmit(handlePhoneLogin)}
              noValidate
              className="space-y-5"
            >
              <h2 className="text-center text-xl font-bold text-[#17231F] mb-6">Welcome Back</h2>

              <NotchedField
                label="Mobile / WhatsApp Number"
                required
                error={phoneLoginForm.formState.errors.mobileNumber?.message}
              >
                <div className="relative flex items-center">
                  <Phone className="w-4 h-4 text-[#94A3B8] absolute left-4 pointer-events-none" />
                  <span className="absolute left-10 text-xs font-semibold text-[#64748B] select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    autoComplete="tel"
                    placeholder="e.g. 9876543210"
                    {...phoneLoginForm.register('mobileNumber')}
                    className="w-full pl-[4.6rem] pr-4 py-3.5 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] font-medium placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
                  />
                </div>
              </NotchedField>

              <NotchedField
                label="Password"
                required
                error={phoneLoginForm.formState.errors.password?.message}
              >
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    {...phoneLoginForm.register('password')}
                    className="w-full pl-11 pr-12 py-3.5 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#64748B] p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </NotchedField>

              <button
                type="submit"
                disabled={phoneLoginForm.formState.isSubmitting}
                className="w-full py-3.5 rounded-full bg-[#087F5B] text-white font-bold text-base hover:bg-[#066347] transition-colors disabled:opacity-60 shadow-sm"
              >
                {phoneLoginForm.formState.isSubmitting ? 'Signing in...' : 'Login'}
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[#E2E8F0]" />
                <span className="shrink mx-3 text-xs font-medium text-[#94A3B8]">or</span>
                <div className="flex-grow border-t border-[#E2E8F0]" />
              </div>

              <button
                type="button"
                onClick={() => setMode('register')}
                className="w-full py-3.5 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] font-bold text-sm hover:bg-[#F6F8F6] transition-colors"
              >
                Sign Up with Phone
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setMode('admin')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#087F5B]"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Platform Admin Login
                </button>
              </div>
            </form>
          )}

          {mode === 'register' && (
            <form
              onSubmit={registerForm.handleSubmit(handleRegister)}
              noValidate
              className="space-y-4"
            >
              <h2 className="text-center text-xl font-bold text-[#17231F] mb-6">
                Create Vendor Account
              </h2>

              <NotchedField
                label="Dairy / Business Name"
                required
                error={registerForm.formState.errors.businessName?.message}
              >
                <div className="relative">
                  <Store className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g. Shree Krishna Dairy"
                    {...registerForm.register('businessName')}
                    className="w-full pl-11 pr-4 py-3 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#087F5B]"
                  />
                </div>
              </NotchedField>

              <NotchedField
                label="Owner Name"
                required
                error={registerForm.formState.errors.ownerName?.message}
              >
                <div className="relative">
                  <User className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g. Ramesh Patel"
                    {...registerForm.register('ownerName')}
                    className="w-full pl-11 pr-4 py-3 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#087F5B]"
                  />
                </div>
              </NotchedField>

              <NotchedField
                label="Mobile / WhatsApp Number"
                required
                error={registerForm.formState.errors.mobileNumber?.message}
              >
                <div className="relative flex items-center">
                  <Phone className="w-4 h-4 text-[#94A3B8] absolute left-4 pointer-events-none" />
                  <span className="absolute left-10 text-xs font-semibold text-[#64748B] select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="e.g. 9876543210"
                    {...registerForm.register('mobileNumber')}
                    className="w-full pl-[4.6rem] pr-4 py-3 rounded-full border border-[#CBD5E1] bg-white font-medium text-[#17231F] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#087F5B]"
                  />
                </div>
              </NotchedField>

              <NotchedField
                label="Password"
                required
                error={registerForm.formState.errors.password?.message}
              >
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Minimum 6 characters"
                    {...registerForm.register('password')}
                    className="w-full pl-11 pr-12 py-3 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#087F5B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#94A3B8] p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </NotchedField>

              <button
                type="submit"
                disabled={registerForm.formState.isSubmitting}
                className="w-full py-3.5 rounded-full bg-[#087F5B] text-white font-bold text-base hover:bg-[#066347] transition-colors disabled:opacity-60"
              >
                {registerForm.formState.isSubmitting ? 'Creating Account...' : 'Create Free Account'}
              </button>

              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full py-2 text-xs font-semibold text-[#087F5B] hover:underline"
              >
                Already have an account? Login
              </button>
            </form>
          )}

          {mode === 'admin' && (
            <form
              onSubmit={adminLoginForm.handleSubmit(handleAdminLogin)}
              noValidate
              className="space-y-5"
            >
              <h2 className="text-center text-xl font-bold text-[#17231F] mb-6">
                Platform Admin Login
              </h2>

              <NotchedField
                label="Admin Email"
                required
                error={adminLoginForm.formState.errors.email?.message}
              >
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="e.g. admin@milkmitra.in"
                    {...adminLoginForm.register('email')}
                    className="w-full pl-11 pr-4 py-3.5 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#087F5B]"
                  />
                </div>
              </NotchedField>

              <NotchedField
                label="Password"
                required
                error={adminLoginForm.formState.errors.password?.message}
              >
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter password"
                    {...adminLoginForm.register('password')}
                    className="w-full pl-11 pr-12 py-3.5 rounded-full border border-[#CBD5E1] bg-white text-[#17231F] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#087F5B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#94A3B8] p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </NotchedField>

              <button
                type="submit"
                disabled={adminLoginForm.formState.isSubmitting}
                className="w-full py-3.5 rounded-full bg-[#17231F] text-white font-bold text-sm hover:bg-black transition-colors disabled:opacity-60"
              >
                {adminLoginForm.formState.isSubmitting ? 'Signing in...' : 'Admin Sign In'}
              </button>

              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full py-2 text-xs font-semibold text-[#087F5B] hover:underline"
              >
                ← Back to Vendor Login
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
