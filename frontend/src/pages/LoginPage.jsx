import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ShieldCheck, Clock, FlaskConical, ArrowRight } from 'lucide-react';
import api from '../api';

const DEMO_USERS = [
  { label: 'Admin', email: 'admin@mediplus.com' },
  { label: 'Reception', email: 'reception@mediplus.com' },
  { label: 'Doctor', email: 'doctor@mediplus.com' },
  { label: 'Lab Tech', email: 'lab@mediplus.com' },
  { label: 'Patient', email: 'patient@mediplus.com' },
];

export default function LoginPage({ onAuth }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('patient@mediplus.com');
  const [password, setPassword] = useState('Password@123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e, overrideEmail) => {
    if (e) e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', {
        email: overrideEmail || email,
        password,
      });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      onAuth(res.data.user);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-teal-950 via-teal-900 to-slate-900 text-white p-12">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
            <Activity className="w-6 h-6 text-teal-300" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">MediPlus</h1>
            <p className="text-xs text-teal-200/80">Healthcare & Diagnostic Network</p>
          </div>
        </div>

        <div className="space-y-6 max-w-md">
          <h2 className="text-4xl font-bold leading-tight">
            Seamless care across every branch.
          </h2>
          <p className="text-teal-100/80 text-sm leading-relaxed">
            Real-time appointment queues, conflict-free slot booking, centralized patient records,
            and transparent lab report tracking—all in one secure platform.
          </p>

          <div className="space-y-3 pt-2 text-sm">
            <div className="flex items-center gap-3 text-teal-100">
              <Clock className="w-4 h-4 text-teal-300" />
              <span>Live serial queue updates without refreshing</span>
            </div>
            <div className="flex items-center gap-3 text-teal-100">
              <FlaskConical className="w-4 h-4 text-teal-300" />
              <span>End-to-end diagnostic report approval workflow</span>
            </div>
            <div className="flex items-center gap-3 text-teal-100">
              <ShieldCheck className="w-4 h-4 text-teal-300" />
              <span>Role-based access control & full audit logging</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-teal-200/60">© 2026 MediPlus Diagnostic Center. Demo environment.</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8 space-y-6">
          <div>
            <div className="lg:hidden flex items-center gap-2 mb-4">
              <Activity className="w-6 h-6 text-teal-600" />
              <span className="font-bold text-slate-900">MediPlus</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Sign in to your account</h2>
            <p className="text-sm text-slate-500 mt-1">
              New patient?{' '}
              <Link to="/signup" className="text-teal-600 hover:text-teal-700 font-medium">
                Create an account
              </Link>
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@mediplus.com"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
              <input
                type="password"
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <button
              disabled={loading}
              className="w-full rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition flex items-center justify-center gap-2 shadow-sm"
            >
              {loading ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
              Quick Demo Access (Password@123)
            </p>
            <div className="flex flex-wrap gap-2">
              {DEMO_USERS.map((d) => (
                <button
                  type="button"
                  key={d.email}
                  onClick={() => {
                    setEmail(d.email);
                    handleLogin(null, d.email);
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-700 text-slate-700 font-medium transition border border-transparent hover:border-teal-200"
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}