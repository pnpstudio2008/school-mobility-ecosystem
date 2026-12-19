import { Bus, LogOut, Radio } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { clearSession, createRealtimeSocket, getStoredUser, getToken } from './api/client';
import { LoginPage } from './pages/LoginPage';
import { SchoolDashboard } from './pages/SchoolDashboard';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { VendorDashboard } from './pages/VendorDashboard';
import { AuthUser } from './types';

export default function App() {
  const [token, setToken] = useState<string | null>(() => getToken());
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [socket, setSocket] = useState<Socket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setWsConnected(false);
      return;
    }
    const s = createRealtimeSocket(token);
    s.on('connect', () => setWsConnected(true));
    s.on('disconnect', () => setWsConnected(false));
    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [token]);

  function handleLogout() {
    clearSession();
    setToken(null);
    setUser(null);
  }

  if (!token || !user) {
    return (
      <LoginPage
        onLoginSuccess={(newToken, newUser) => {
          setToken(newToken);
          setUser(newUser);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center">
              <Bus className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900 leading-none">
                School Mobility Ecosystem
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {user.role.replace(/_/g, ' ')} · {user.fullName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                wsConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              <Radio className="w-3 h-3" />
              {wsConnected ? 'Realtime Live' : 'Connecting WS'}
            </span>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main>
        {user.role === 'SCHOOL_ADMIN' && <SchoolDashboard socket={socket} />}
        {user.role === 'VENDOR' && <VendorDashboard socket={socket} />}
        {user.role === 'SUPER_ADMIN' && <SuperAdminDashboard />}
      </main>
    </div>
  );
}
