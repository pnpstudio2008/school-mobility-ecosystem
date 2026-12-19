import { Activity, Building2, ShieldCheck, Truck } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

export function SuperAdminDashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [schoolForm, setSchoolForm] = useState({
    name: '',
    code: '',
    address: '',
    city: 'Ahmedabad',
    state: 'Gujarat',
    latitude: 23.03,
    longitude: 72.53,
    contactEmail: '',
    contactPhone: '',
  });

  const load = useCallback(async () => {
    const res = await apiRequest('/admin/overview');
    setData(res);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onboardSchool(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/admin/schools', {
        method: 'POST',
        body: JSON.stringify(schoolForm),
      });
      setSchoolForm({
        name: '',
        code: '',
        address: '',
        city: 'Ahmedabad',
        state: 'Gujarat',
        latitude: 23.03,
        longitude: 72.53,
        contactEmail: '',
        contactPhone: '',
      });
      await load();
    } catch (err: any) {
      alert(err.message);
    }
  }

  if (loading) return <div className="p-8 text-center text-slate-500">Loading Super Admin Console...</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Super Administrator Console</h1>
        <p className="text-sm text-slate-500">Multi-tenant onboarding, security monitoring, and immutable system audit logs.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" /> Onboarded Schools</div>
          <div className="text-2xl font-extrabold mt-1">{data.metrics.totalSchools}</div>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5"><Truck className="w-3.5 h-3.5" /> Transport Vendors</div>
          <div className="text-2xl font-extrabold mt-1">{data.metrics.totalVendors}</div>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" /> Live Active Trips</div>
          <div className="text-2xl font-extrabold mt-1 text-blue-700">{data.metrics.activeTrips}</div>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Audit Entries</div>
          <div className="text-2xl font-extrabold mt-1">{data.auditLogs.length}</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <form onSubmit={onboardSchool} className="bg-white rounded-xl border p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Onboard New School Tenant</h2>
          <input required placeholder="School Name" value={schoolForm.name} onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
          <input required placeholder="School Code (e.g. DPS-02)" value={schoolForm.code} onChange={(e) => setSchoolForm({ ...schoolForm, code: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
          <input required placeholder="Address" value={schoolForm.address} onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <input required type="email" placeholder="Contact Email" value={schoolForm.contactEmail} onChange={(e) => setSchoolForm({ ...schoolForm, contactEmail: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
            <input required placeholder="Phone" value={schoolForm.contactPhone} onChange={(e) => setSchoolForm({ ...schoolForm, contactPhone: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
          </div>
          <button type="submit" className="w-full py-2 rounded-lg bg-indigo-700 text-white text-xs font-semibold hover:bg-indigo-800 cursor-pointer">
            Onboard School
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-xl border p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Tenant Schools & Vendors</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {data.schools.map((s: any) => (
              <div key={s.id} className="p-3 rounded-lg border border-slate-200 text-xs">
                <div className="font-bold text-slate-900">{s.name} ({s.code})</div>
                <div className="text-slate-600 mt-0.5">{s.city}, {s.state}</div>
                <div className="mt-2 text-teal-700 font-semibold">
                  {s.student_count} students · {s.vendor_count} vendor(s) · {s.subscription_tier}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border overflow-hidden">
        <div className="p-4 border-b">
          <h2 className="text-sm font-bold text-slate-900">Immutable System Audit Logs</h2>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor & Role</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Entity</th>
                <th className="px-4 py-2.5">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.auditLogs.map((al: any) => (
                <tr key={al.id}>
                  <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{new Date(al.created_at).toLocaleString()}</td>
                  <td className="px-4 py-2 font-medium">{al.actor_name || 'System'} ({al.actor_role})</td>
                  <td className="px-4 py-2 font-mono text-indigo-700">{al.action}</td>
                  <td className="px-4 py-2">{al.entity_type}</td>
                  <td className="px-4 py-2 text-slate-500">{JSON.stringify(al.metadata)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
