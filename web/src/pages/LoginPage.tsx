import { Bus, ShieldCheck, Building2, LockKeyhole, ArrowRight } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { apiRequest, setSession } from '../api/client';
import { AuthUser } from '../types';

interface LoginPageProps {
  onLoginSuccess: (token: string, user: AuthUser) => void;
}

const DEMO_ACCOUNTS = [
  {
    label: 'School Administrator',
    subtitle: 'Dr. Kavita Joshi · Sunrise Public School',
    email: 'school@sunrise.edu.in',
    password: 'Password@123',
    icon: Building2,
    accent: 'border-teal-200 bg-teal-50/70 hover:bg-teal-50 text-teal-900',
  },
  {
    label: 'Transport Vendor',
    subtitle: 'Suresh Parmar · SafeWheels Fleet Services',
    email: 'vendor@safewheels.in',
    password: 'Password@123',
    icon: Bus,
    accent: 'border-sky-200 bg-sky-50/70 hover:bg-sky-50 text-sky-900',
  },
  {
    label: 'Platform Super Admin',
    subtitle: 'Parth Desai · Multi-Tenant SaaS Console',
    email: 'superadmin@schoolmobility.in',
    password: 'Password@123',
    icon: ShieldCheck,
    accent: 'border-indigo-200 bg-indigo-50/70 hover:bg-indigo-50 text-indigo-900',
  },
];

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [identifier, setIdentifier] = useState('school@sunrise.edu.in');
  const [password, setPassword] = useState('Password@123');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitCredentials(idVal: string, passVal: string) {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ accessToken: string; user: AuthUser }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ identifier: idVal, password: passVal }),
        },
      );
      if (data.user.role === 'DRIVER' || data.user.role === 'PARENT') {
        throw new Error(
          `Signed in as ${data.user.role}. Parents & Drivers use the Android Mobile Applications; please log into the Web Portal as School Admin, Transport Vendor, or Super Admin.`,
        );
      }
      setSession(data.accessToken, data.user);
      onLoginSuccess(data.accessToken, data.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submitCredentials(identifier, password);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex items-center justify-center p-4">
      <div className="max-w-5xl w-full grid md:grid-cols-2 bg-white rounded-2xl shadow-2xl overflow-hidden border border-white/10">
        {/* Left Hero */}
        <div className="bg-gradient-to-br from-teal-700 to-emerald-900 text-white p-8 md:p-10 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold tracking-wider uppercase mb-6">
              EdTech · Student Safety · SaaS
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight leading-tight">
              School Mobility Ecosystem
            </h1>
            <p className="mt-3 text-teal-100 text-sm leading-relaxed">
              Every route monitored. Every student accounted for. Every journey recorded.
            </p>
            <div className="mt-8 space-y-3 text-sm text-teal-50/90">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 text-emerald-300">●</span>
                <span>Live vehicle telemetry & 50–100m stop geofencing</span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 text-emerald-300">●</span>
                <span>Independent Morning (Home → School) & Afternoon (School → Home) workflows</span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 text-emerald-300">●</span>
                <span>Privacy-gated parent tracking & immutable audit ledger</span>
              </div>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-white/15 text-xs text-teal-100/80">
            Connected to centralized NestJS + PostgreSQL backend · Synced with Driver & Parent Android Apps
          </div>
        </div>

        {/* Right Login Form & Demo Switcher */}
        <div className="p-8 md:p-10 bg-white">
          <div className="flex items-center gap-2 text-slate-800 mb-6">
            <LockKeyhole className="w-5 h-5 text-teal-700" />
            <h2 className="text-xl font-bold">Operations Portal Sign In</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Email or Phone Number
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                placeholder="school@sunrise.edu.in"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In to Dashboard'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              Quick Pilot Demo Access
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setIdentifier(acc.email);
                      setPassword(acc.password);
                      submitCredentials(acc.email, acc.password);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition flex items-center justify-between cursor-pointer ${acc.accent}`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <div>
                        <div className="text-xs font-bold">{acc.label}</div>
                        <div className="text-[11px] opacity-80">{acc.subtitle}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold">Launch →</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
