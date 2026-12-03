import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Scale, Lock, Mail, Eye, EyeOff, ArrowRight, SearchCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../lib/formatters';

export default function LoginPage() {
  const { signIn, isSupabaseConfigured } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const from = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your registered email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password });
      toast.success('Authenticated successfully. Welcome to OCCMS.');
      navigate(from, { replace: true });
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid email or password.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 lg:flex-row">
      {/* Left Official Judiciary Brand Panel */}
      <div className="flex flex-col justify-between bg-navy-950 px-8 py-10 text-white lg:w-5/12 lg:px-12 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-400/40">
              <Scale className="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <p className="text-base font-extrabold tracking-wider text-white">OCCMS</p>
              <p className="text-xs text-navy-300">Digital Judiciary Management Portal</p>
            </div>
          </div>

          <h1 className="mt-10 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            Online Court Case Management System
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-navy-200">
            Unified digital platform for court administrators, judges, advocates, registry staff,
            and citizens to file cases, schedule hearings, manage judicial documents, and track
            proceedings transparently.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              'Role-Based Judiciary Portals',
              'Digital Case & Hearing Docket',
              'Encrypted Document Vault',
              'Real-Time Citizen Case Tracking',
            ].map((item) => (
              <div
                key={item}
                className="rounded-lg border border-navy-800 bg-navy-900/70 px-3.5 py-2.5 text-xs font-medium text-navy-100"
              >
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 border-t border-navy-800/80 pt-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Public Citizen Portal
          </p>
          <p className="mt-1 text-xs text-navy-200">
            Looking to check the status or next hearing date of a court case without logging in?
          </p>
          <Link
            to="/track"
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-navy-950 transition hover:bg-amber-400"
          >
            <SearchCheck className="h-4 w-4" />
            <span>Open Public Case Tracker</span>
          </Link>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex flex-1 items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-md">
          {!isSupabaseConfigured && (
            <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-bold">Supabase Configuration Required</p>
                  <p className="mt-1 leading-relaxed">
                    Create a <code>.env</code> file from <code>.env.example</code> with your{' '}
                    <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to enable
                    authentication and database queries.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="card p-8">
            <h2 className="text-2xl font-bold text-navy-900">Portal Sign In</h2>
            <p className="mt-1 text-sm text-slate-500">
              Sign in with your authorized judiciary or citizen account.
            </p>

            {errorMsg && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="label-text" htmlFor="login-email">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@court-portal.gov"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="label-text" htmlFor="login-password">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-field pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                <span>{submitting ? 'Authenticating...' : 'Sign In to Portal'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="font-semibold text-navy-800 hover:underline">
                Register New Account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
