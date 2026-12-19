import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Plus,
  RefreshCw,
  ShieldAlert,
  Users,
  Wrench,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { apiRequest } from '../api/client';
import { FleetMap } from '../components/FleetMap';
import { StatusBadge } from '../components/StatusBadge';
import { ActiveTrip, EmergencyLog } from '../types';

interface SchoolDashboardProps {
  socket: Socket | null;
}

const REPORT_TYPES = [
  { id: 'daily_attendance', label: 'Daily Transportation Attendance' },
  { id: 'morning_pickup', label: 'Morning Pickup Report' },
  { id: 'school_arrival', label: 'School Arrival Report' },
  { id: 'afternoon_pickup', label: 'Afternoon Pickup Report' },
  { id: 'home_drop', label: 'Home Drop Report' },
  { id: 'student_absence', label: 'Student Absence (NOT COMING) Report' },
  { id: 'self_status', label: 'SELF Status (With Parent) Report' },
  { id: 'route_performance', label: 'Route Performance Report' },
  { id: 'incident', label: 'Incident & Emergency Report' },
];

export function SchoolDashboard({ socket }: SchoolDashboardProps) {
  const [tab, setTab] = useState<'overview' | 'monitoring' | 'students' | 'reports' | 'alerts'>('overview');
  const [data, setData] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [reportType, setReportType] = useState('daily_attendance');
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportRows, setReportRows] = useState<any[]>([]);
  const [liveLocations, setLiveLocations] = useState<Record<string, any>>({});
  const [liveFeed, setLiveFeed] = useState<Array<{ id: string; text: string; time: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add Student Modal state
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newStudent, setNewStudent] = useState({
    admissionNumber: '',
    fullName: '',
    className: 'Class 4',
    section: 'A',
    pickupAddress: 'Satellite Cross Road, Ahmedabad',
    pickupLat: 23.0258,
    pickupLng: 72.5076,
    dropAddress: 'Satellite Cross Road, Ahmedabad',
    dropLat: 23.0258,
    dropLng: 72.5076,
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
  });

  // Event Correction Modal state
  const [correctionTarget, setCorrectionTarget] = useState<any>(null);
  const [correctedStatus, setCorrectedStatus] = useState('DROPPED_AT_SCHOOL');
  const [correctionNotes, setCorrectionNotes] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      setError(null);
      const [dashRes, studentsRes] = await Promise.all([
        apiRequest('/school/dashboard'),
        apiRequest('/school/students'),
      ]);
      setData(dashRes);
      setStudents(studentsRes);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReport = useCallback(async (type: string, date: string) => {
    try {
      const res = await apiRequest(`/school/reports?type=${type}&date=${date}`);
      setReportRows(res.rows || []);
    } catch (err: any) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (tab === 'reports') {
      loadReport(reportType, reportDate);
    }
  }, [tab, reportType, reportDate, loadReport]);

  useEffect(() => {
    if (!socket) return;
    const onLocation = (payload: any) => {
      setLiveLocations((prev) => ({
        ...prev,
        [payload.tripId]: {
          lat: payload.latitude,
          lng: payload.longitude,
          speedKmh: payload.speedKmh,
          routeDeviation: payload.routeDeviation,
          lastLocationAt: payload.lastLocationAt,
        },
      }));
    };
    const onEvent = (payload: any) => {
      setLiveFeed((prev) => [
        {
          id: payload.event?.id || String(Date.now()),
          text: `${payload.studentName} → ${payload.status}`,
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 14),
      ]);
      loadDashboard();
    };
    const onEmergency = (payload: any) => {
      setLiveFeed((prev) => [
        {
          id: payload.id || String(Date.now()),
          text: `🚨 ALERT: ${payload.emergency_type} — ${payload.description}`,
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 14),
      ]);
      loadDashboard();
    };

    socket.on('tracking:location', onLocation);
    socket.on('trip:event', onEvent);
    socket.on('emergency:new', onEmergency);
    return () => {
      socket.off('tracking:location', onLocation);
      socket.off('trip:event', onEvent);
      socket.off('emergency:new', onEmergency);
    };
  }, [socket, loadDashboard]);

  async function handleCreateStudent(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/school/students', {
        method: 'POST',
        body: JSON.stringify(newStudent),
      });
      setShowAddStudent(false);
      setNewStudent((s) => ({ ...s, admissionNumber: '', fullName: '', guardianName: '', guardianPhone: '', guardianEmail: '' }));
      await loadDashboard();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleToggleEligibility(st: any) {
    await apiRequest(`/school/students/${st.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ transportEligible: !st.transport_eligible }),
    });
    await loadDashboard();
  }

  async function handleSubmitCorrection(e: FormEvent) {
    e.preventDefault();
    if (!correctionTarget?.trip_id || !correctionTarget?.last_event_id) {
      alert('No verifiable trip event found to correct for this student today.');
      return;
    }
    try {
      await apiRequest(`/trips/${correctionTarget.trip_id}/events`, {
        method: 'POST',
        body: JSON.stringify({
          studentId: correctionTarget.student_id,
          eventType: 'CORRECTION',
          supersedesEventId: correctionTarget.last_event_id,
          correctedStatus,
          notes: correctionNotes || 'Authorized administrative correction',
        }),
      });
      setCorrectionTarget(null);
      setCorrectionNotes('');
      await loadDashboard();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleEmergencyAction(id: string, status: 'ACKNOWLEDGED' | 'RESOLVED') {
    await apiRequest(`/emergencies/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, resolutionNotes: `Handled by School Admin (${status})` }),
    });
    await loadDashboard();
  }

  function exportCsv() {
    if (reportRows.length === 0) return;
    const keys = Object.keys(reportRows[0]);
    const csv = [
      keys.join(','),
      ...reportRows.map((row) =>
        keys.map((k) => JSON.stringify(row[k] ?? '')).join(','),
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}_${reportDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading School Administration Dashboard...</div>;
  }

  const ov = data?.overview || {};
  const trips: ActiveTrip[] = data?.trips || [];
  const alerts: EmergencyLog[] = data?.emergencyAlerts || [];
  const monitoring: any[] = data?.studentMonitoring || [];

  const kpis = [
    { label: 'Transport Students', value: ov.totalTransportStudents ?? 0, tone: 'text-slate-900' },
    { label: 'Active Vehicles', value: `${ov.totalActiveVehicles ?? 0} / ${ov.totalRegisteredVehicles ?? 0}`, tone: 'text-sky-700' },
    { label: 'Active Trips', value: ov.activeTrips ?? 0, tone: 'text-blue-700' },
    { label: 'Picked Up (Onboard)', value: ov.studentsPickedUp ?? 0, tone: 'text-sky-700' },
    { label: 'Awaiting Pickup', value: ov.studentsAwaitingPickup ?? 0, tone: 'text-amber-700' },
    { label: 'Dropped at School', value: ov.studentsDroppedAtSchool ?? 0, tone: 'text-emerald-700' },
    { label: 'Dropped at Home', value: ov.studentsDroppedAtHome ?? 0, tone: 'text-emerald-700' },
    { label: 'SELF / Absent', value: `${ov.selfStudents ?? 0} / ${ov.absentStudents ?? 0}`, tone: 'text-violet-700' },
    { label: 'Open Alerts', value: ov.openEmergencyAlerts ?? 0, tone: ov.openEmergencyAlerts > 0 ? 'text-rose-600' : 'text-slate-700' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header + Sub-nav */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{data?.school?.name || 'School Dashboard'}</h1>
          <p className="text-sm text-slate-500">{data?.school?.address} · School-Wide Safety & Attendance Monitor</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'overview', label: 'Overview & Live Map', icon: MapPin },
            { id: 'monitoring', label: 'Student-Wise Status', icon: Users },
            { id: 'students', label: 'Student Records', icon: Plus },
            { id: 'reports', label: 'Reports (9)', icon: FileText },
            { id: 'alerts', label: `Alerts (${ov.openEmergencyAlerts ?? 0})`, icon: AlertTriangle },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
          <button
            onClick={loadDashboard}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
            <div className={`text-xl font-extrabold mt-1 ${k.tone}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Bus className="w-4 h-4 text-teal-700" />
                  Live Vehicle Monitoring (OpenStreetMap)
                </h2>
                <span className="text-xs text-slate-500">
                  {trips.filter((t) => t.status === 'IN_PROGRESS').length} active trip(s) today
                </span>
              </div>
              <FleetMap school={data?.school} trips={trips} liveLocations={liveLocations} />
            </div>

            {/* Active / Today Trips */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 mb-3">Today's Trips & Assigned Vehicles</h2>
              {trips.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  No trips started yet today. Start a route from the Driver Mobile App to see live GPS & pickup events here.
                </p>
              ) : (
                <div className="space-y-3">
                  {trips.map((trip) => (
                    <div key={trip.id} className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900">{trip.route_name}</div>
                          <div className="text-xs text-slate-600">
                            Vehicle: <b>{trip.registration_number}</b> · Driver: <b>{trip.driver_name}</b> ({trip.driver_phone})
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={trip.direction} />
                          <StatusBadge status={trip.status} />
                        </div>
                      </div>
                      {trip.students && trip.students.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {trip.students.map((st) => (
                            <div
                              key={st.student_id}
                              className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs flex items-center gap-2"
                            >
                              <span className="font-medium text-slate-800">{st.student_name}</span>
                              <StatusBadge status={st.current_status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right column: Real-time Event Feed & Alerts */}
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 mb-3">Real-Time Socket Feed</h2>
              {liveFeed.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Listening for live Driver GPS, Boarding, Drop-off, and Emergency events...
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {liveFeed.map((item) => (
                    <div key={item.id} className="text-xs p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="font-medium text-slate-800">{item.text}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{item.time}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                Recent Operational Alerts
              </h2>
              {alerts.length === 0 ? (
                <p className="text-xs text-slate-500">No emergency or exception alerts logged.</p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {alerts.slice(0, 6).map((a) => (
                    <div key={a.id} className="p-2.5 rounded-lg border border-slate-200 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={a.severity} />
                        <StatusBadge status={a.status} />
                      </div>
                      <div className="font-semibold text-slate-900 mt-1.5">{a.emergency_type.replace(/_/g, ' ')}</div>
                      <div className="text-slate-600 mt-0.5">{a.description}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'monitoring' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Student-Wise Live Transport Monitoring</h2>
              <p className="text-xs text-slate-500">
                Includes immutable last verified event, timestamps, tracking status, and authorized correction workflow.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Routes (AM / PM)</th>
                  <th className="px-4 py-3">Vehicle & Driver</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pickup / Drop</th>
                  <th className="px-4 py-3">Parent Tracking</th>
                  <th className="px-4 py-3">Audit Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monitoring.map((m) => (
                  <tr key={m.student_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{m.full_name}</div>
                      <div className="text-slate-500">{m.class_name}-{m.section} · {m.admission_number}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>AM: {m.morning_route_name || '—'}</div>
                      <div className="text-slate-500">PM: {m.afternoon_route_name || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{m.vehicle_reg || '—'}</div>
                      <div className="text-slate-500">{m.driver_name || ''}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.current_status || 'SCHEDULED'} />
                      {m.confirmation_source && (
                        <div className="text-[10px] text-slate-400 mt-1">{m.confirmation_source}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>In: {m.pickup_at ? new Date(m.pickup_at).toLocaleTimeString() : '—'}</div>
                      <div>Out: {m.drop_at ? new Date(m.drop_at).toLocaleTimeString() : '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      {m.parent_tracking_active ? (
                        <span className="text-emerald-700 font-semibold">● Live Active</span>
                      ) : (
                        <span className="text-slate-400">Inactive</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {m.last_event_id && (
                        <button
                          onClick={() => {
                            setCorrectionTarget(m);
                            setCorrectedStatus(m.current_status || 'DROPPED_AT_SCHOOL');
                          }}
                          className="px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" />
                          Correct
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-slate-900">School Student & Guardian Directory</h2>
            <button
              onClick={() => setShowAddStudent(true)}
              className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Student & Guardian
            </button>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Admission #</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Pickup / Drop Address</th>
                  <th className="px-4 py-3">Linked Guardians</th>
                  <th className="px-4 py-3">Transport Eligible</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((st) => (
                  <tr key={st.id}>
                    <td className="px-4 py-3 font-mono text-slate-700">{st.admission_number}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{st.full_name}</td>
                    <td className="px-4 py-3">{st.class_name}-{st.section}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>AM: {st.pickup_address}</div>
                      <div className="text-slate-400">PM: {st.drop_address}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {(st.guardians || []).map((g: any) => `${g.fullName} (${g.phone})`).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleToggleEligibility(st)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                          st.transport_eligible
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {st.transport_eligible ? 'Eligible' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                {REPORT_TYPES.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <button
              onClick={exportCsv}
              disabled={reportRows.length === 0}
              className="px-3.5 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV ({reportRows.length})
            </button>
          </div>

          {reportRows.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No records found for this report on {reportDate}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                  <tr>
                    {Object.keys(reportRows[0]).map((key) => (
                      <th key={key} className="px-3 py-2.5 whitespace-nowrap">
                        {key.replace(/_/g, ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportRows.map((row, idx) => (
                    <tr key={idx}>
                      {Object.values(row).map((val: any, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-slate-700 whitespace-nowrap">
                          {val == null ? '—' : typeof val === 'object' ? JSON.stringify(val) : String(val)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'alerts' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
          <h2 className="text-base font-bold text-slate-900">Exception & Emergency Management Log</h2>
          {alerts.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">No incidents reported.</p>
          ) : (
            <div className="space-y-3">
              {alerts.map((a) => (
                <div key={a.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.severity} />
                      <StatusBadge status={a.status} />
                      <span className="text-xs font-bold text-slate-800">{a.emergency_type.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="text-sm text-slate-700 mt-1">{a.description}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {a.registration_number ? `Vehicle ${a.registration_number} · ` : ''}
                      {a.driver_name ? `Driver ${a.driver_name} · ` : ''}
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.status === 'OPEN' && (
                      <button
                        onClick={() => handleEmergencyAction(a.id, 'ACKNOWLEDGED')}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                      >
                        Acknowledge
                      </button>
                    )}
                    {a.status !== 'RESOLVED' && (
                      <button
                        onClick={() => handleEmergencyAction(a.id, 'RESOLVED')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Student Modal */}
      {showAddStudent && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateStudent} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Create Student & Link Guardian</h3>
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="Admission # (e.g. SPS-2026-109)" value={newStudent.admissionNumber} onChange={(e) => setNewStudent({ ...newStudent, admissionNumber: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required placeholder="Student Full Name" value={newStudent.fullName} onChange={(e) => setNewStudent({ ...newStudent, fullName: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required placeholder="Class" value={newStudent.className} onChange={(e) => setNewStudent({ ...newStudent, className: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required placeholder="Section" value={newStudent.section} onChange={(e) => setNewStudent({ ...newStudent, section: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
            </div>
            <input required placeholder="Pickup Address" value={newStudent.pickupAddress} onChange={(e) => setNewStudent({ ...newStudent, pickupAddress: e.target.value, dropAddress: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
            <div className="grid grid-cols-3 gap-2">
              <input required placeholder="Guardian Name" value={newStudent.guardianName} onChange={(e) => setNewStudent({ ...newStudent, guardianName: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required placeholder="Guardian Phone" value={newStudent.guardianPhone} onChange={(e) => setNewStudent({ ...newStudent, guardianPhone: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required type="email" placeholder="Guardian Email" value={newStudent.guardianEmail} onChange={(e) => setNewStudent({ ...newStudent, guardianEmail: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddStudent(false)} className="px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white cursor-pointer">Save Student</button>
            </div>
          </form>
        </div>
      )}

      {/* Authorized Event Correction Modal */}
      {correctionTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitCorrection} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Authorized Event Correction</h3>
            <p className="text-xs text-slate-600">
              Original event for <b>{correctionTarget.full_name}</b> is preserved in the immutable ledger. This creates a linked CORRECTION record under your admin identity.
            </p>
            <select value={correctedStatus} onChange={(e) => setCorrectedStatus(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-xs font-semibold">
              <option value="PICKED_UP">PICKED UP</option>
              <option value="NOT_COMING">NOT COMING</option>
              <option value="SELF">SELF (With Parent)</option>
              <option value="DROPPED_AT_SCHOOL">DROPPED AT SCHOOL</option>
              <option value="PICKED_FROM_SCHOOL">PICKED FROM SCHOOL</option>
              <option value="DROPPED_AT_HOME">DROPPED AT HOME</option>
              <option value="EXCEPTION">EXCEPTION</option>
            </select>
            <textarea required rows={3} placeholder="Reason & verification note..." value={correctionNotes} onChange={(e) => setCorrectionNotes(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCorrectionTarget(null)} className="px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white cursor-pointer">Record Correction</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
