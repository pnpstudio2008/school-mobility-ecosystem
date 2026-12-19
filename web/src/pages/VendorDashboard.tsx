import { Bus, Map as MapIcon, Plus, RefreshCw, Route, UserCheck, Users } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { apiRequest } from '../api/client';
import { FleetMap } from '../components/FleetMap';
import { StatusBadge } from '../components/StatusBadge';
import { ActiveTrip, RouteItem } from '../types';

export function VendorDashboard({ socket }: { socket: Socket | null }) {
  const [tab, setTab] = useState<'overview' | 'vehicles' | 'drivers' | 'routes' | 'allocations'>('overview');
  const [data, setData] = useState<any>(null);
  const [liveLocations, setLiveLocations] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Forms
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [vForm, setVForm] = useState({
    registrationNumber: '',
    category: 'SCHOOL_BUS',
    model: 'Tata Starbus',
    seatingCapacity: 32,
    ownershipType: 'VENDOR_OWNED',
  });

  const [showAddDriver, setShowAddDriver] = useState(false);
  const [dForm, setDForm] = useState({
    fullName: '',
    mobileNumber: '',
    email: '',
    licenseNumber: '',
    licenseValidity: '2030-12-31',
    assignedVehicleId: '',
  });

  const [showAddRoute, setShowAddRoute] = useState(false);
  const [rForm, setRForm] = useState({
    name: '',
    direction: 'MORNING',
    startingPoint: 'Satellite Hub',
    destination: 'Sunrise Public School',
    startLat: 23.0258,
    startLng: 72.5076,
    destLat: 23.0365,
    destLng: 72.545,
    assignedVehicleId: '',
    assignedDriverId: '',
    scheduledStartTime: '07:20',
    stopName: 'Satellite Cross Road Stop',
    stopLat: 23.0275,
    stopLng: 72.515,
    geofenceRadiusM: 75,
  });

  const [allocEdits, setAllocEdits] = useState<Record<string, { morningRouteId: string; afternoonRouteId: string }>>({});

  const loadFleet = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest('/vendor/fleet');
      setData(res);
      const map: Record<string, { morningRouteId: string; afternoonRouteId: string }> = {};
      for (const st of res.students || []) {
        map[st.id] = {
          morningRouteId: st.morning_route_id || '',
          afternoonRouteId: st.afternoon_route_id || '',
        };
      }
      setAllocEdits(map);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFleet();
  }, [loadFleet]);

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
    const onEvent = () => loadFleet();
    socket.on('tracking:location', onLocation);
    socket.on('trip:event', onEvent);
    return () => {
      socket.off('tracking:location', onLocation);
      socket.off('trip:event', onEvent);
    };
  }, [socket, loadFleet]);

  async function handleCreateVehicle(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/vendor/vehicles', {
        method: 'POST',
        body: JSON.stringify({ ...vForm, seatingCapacity: Number(vForm.seatingCapacity) }),
      });
      setShowAddVehicle(false);
      setVForm({ registrationNumber: '', category: 'SCHOOL_BUS', model: 'Tata Starbus', seatingCapacity: 32, ownershipType: 'VENDOR_OWNED' });
      await loadFleet();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function toggleVehicleMaintenance(v: any) {
    const next = v.availability_status === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE';
    await apiRequest(`/vendor/vehicles/${v.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ availabilityStatus: next }),
    });
    await loadFleet();
  }

  async function handleCreateDriver(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/vendor/drivers', {
        method: 'POST',
        body: JSON.stringify({
          ...dForm,
          assignedVehicleId: dForm.assignedVehicleId || undefined,
        }),
      });
      setShowAddDriver(false);
      setDForm({ fullName: '', mobileNumber: '', email: '', licenseNumber: '', licenseValidity: '2030-12-31', assignedVehicleId: '' });
      await loadFleet();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleCreateRoute(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/vendor/routes', {
        method: 'POST',
        body: JSON.stringify({
          name: rForm.name,
          direction: rForm.direction,
          startingPoint: rForm.startingPoint,
          destination: rForm.destination,
          startLat: Number(rForm.startLat),
          startLng: Number(rForm.startLng),
          destLat: Number(rForm.destLat),
          destLng: Number(rForm.destLng),
          assignedVehicleId: rForm.assignedVehicleId || undefined,
          assignedDriverId: rForm.assignedDriverId || undefined,
          scheduledStartTime: rForm.scheduledStartTime,
          stops: [
            {
              stopName: rForm.stopName,
              stopOrder: 1,
              latitude: Number(rForm.stopLat),
              longitude: Number(rForm.stopLng),
              geofenceRadiusM: Number(rForm.geofenceRadiusM),
              expectedArrivalTime: rForm.scheduledStartTime,
            },
          ],
        }),
      });
      setShowAddRoute(false);
      await loadFleet();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function saveStudentAllocation(studentId: string) {
    const edit = allocEdits[studentId];
    if (!edit) return;
    try {
      await apiRequest('/vendor/allocations', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          morningRouteId: edit.morningRouteId || null,
          afternoonRouteId: edit.afternoonRouteId || null,
        }),
      });
      await loadFleet();
    } catch (err: any) {
      alert(err.message);
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading Transport Vendor Dashboard...</div>;
  }

  const kpis = data?.kpis || {};
  const routes: RouteItem[] = data?.routes || [];
  const vehicles: any[] = data?.vehicles || [];
  const drivers: any[] = data?.drivers || [];
  const students: any[] = data?.students || [];
  const trips: ActiveTrip[] = data?.trips || [];

  const morningRoutes = routes.filter((r) => r.direction === 'MORNING');
  const afternoonRoutes = routes.filter((r) => r.direction === 'AFTERNOON');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{data?.vendor?.name || 'Vendor Fleet Portal'}</h1>
          <p className="text-sm text-slate-500">
            Serving {data?.vendor?.school_name} · Fleet, Route, Geofence & Driver Allocation
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'overview', label: 'Fleet & Active Trips', icon: MapIcon },
            { id: 'vehicles', label: 'Vehicles', icon: Bus },
            { id: 'drivers', label: 'Drivers', icon: UserCheck },
            { id: 'routes', label: 'Morning & Afternoon Routes', icon: Route },
            { id: 'allocations', label: 'Student Allocations', icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  tab === item.id
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
          <button
            onClick={loadFleet}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
      )}

      {/* 7 KPI Cards (PDF 5.1) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Registered Vehicles', value: kpis.totalRegisteredVehicles ?? 0 },
          { label: 'Registered Drivers', value: kpis.totalRegisteredDrivers ?? 0 },
          { label: 'Assigned Students', value: kpis.totalAssignedStudents ?? 0 },
          { label: 'Active Routes', value: kpis.totalActiveRoutes ?? 0 },
          { label: 'Active Vehicles', value: kpis.activeVehicles ?? 0 },
          { label: 'Completed Trips', value: kpis.completedTrips ?? 0 },
          { label: 'Pending Confirmations', value: kpis.pendingStudentConfirmations ?? 0 },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">{k.value}</div>
          </div>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <h2 className="text-sm font-bold text-slate-800 mb-3">
              Route Polylines, Stop Geofence Boundaries (50–100m), & Active Fleet
            </h2>
            <FleetMap
              school={
                data?.vendor
                  ? {
                      name: data.vendor.school_name,
                      latitude: data.vendor.school_lat,
                      longitude: data.vendor.school_lng,
                    }
                  : null
              }
              routes={routes}
              trips={trips}
              liveLocations={liveLocations}
            />
          </div>
        </div>
      )}

      {tab === 'vehicles' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-slate-900">Vehicle Management (Buses & Private Vans)</h2>
            <button
              onClick={() => setShowAddVehicle(true)}
              className="px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Register Vehicle
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {vehicles.map((v) => (
              <div key={v.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-base text-slate-900">{v.registration_number}</div>
                  <StatusBadge status={v.availability_status} />
                </div>
                <div className="text-xs text-slate-600">
                  {v.model} · <b>{v.category.replace(/_/g, ' ')}</b> · Capacity: {v.seating_capacity} seats
                </div>
                <div className="text-xs text-slate-600">
                  Ownership: <b>{v.ownership_type.replace(/_/g, ' ')}</b> · Driver: <b>{v.assigned_driver_name || 'Unassigned'}</b>
                </div>
                <div className="pt-2 flex justify-between items-center border-t border-slate-100 text-[11px] text-slate-500">
                  <span>Fitness: {v.document_info?.fitnessValidTill || 'Verified'}</span>
                  <button
                    onClick={() => toggleVehicleMaintenance(v)}
                    className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    {v.availability_status === 'MAINTENANCE' ? 'Mark Available' : 'Set Maintenance'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'drivers' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-slate-900">Driver Roster & Vehicle Assignments</h2>
            <button
              onClick={() => setShowAddDriver(true)}
              className="px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Register Driver
            </button>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Driver Name</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">License & Validity</th>
                  <th className="px-4 py-3">Assigned Vehicle</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-bold text-slate-900">{d.full_name}</td>
                    <td className="px-4 py-3 text-slate-700">{d.mobile_number}</td>
                    <td className="px-4 py-3 text-slate-600">{d.license_number} (exp {String(d.license_validity).slice(0, 10)})</td>
                    <td className="px-4 py-3 font-semibold text-sky-800">{d.assigned_vehicle_reg || 'Unassigned'}</td>
                    <td className="px-4 py-3"><StatusBadge status={d.employment_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'routes' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-slate-900">Independent Morning & Afternoon Routes</h2>
            <button
              onClick={() => setShowAddRoute(true)}
              className="px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Route
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {routes.map((r) => (
              <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm text-slate-900">{r.name}</div>
                  <StatusBadge status={r.direction} />
                </div>
                <div className="text-xs text-slate-600">
                  {r.starting_point} → {r.destination} · Start: <b>{r.scheduled_start_time}</b>
                </div>
                <div className="text-xs text-slate-600">
                  Vehicle: <b>{r.vehicle_reg || 'Unassigned'}</b> · Driver: <b>{r.driver_name || 'Unassigned'}</b>
                </div>
                <div className="border-t border-slate-100 pt-2 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Ordered Stops & Geofence Radius</div>
                  {(r.stops || []).map((s) => (
                    <div key={s.id} className="text-xs flex justify-between text-slate-700 bg-slate-50 px-2.5 py-1 rounded">
                      <span>#{s.stop_order} {s.stop_name}</span>
                      <span className="text-slate-500">{s.expected_arrival_time} · {s.geofence_radius_m}m</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'allocations' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Student Morning & Afternoon Route Allocation</h2>
            <p className="text-xs text-slate-500">
              Assign independent morning and afternoon routes for each eligible student from the school database.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Morning Route (HOME → SCHOOL)</th>
                  <th className="px-4 py-3">Afternoon Route (SCHOOL → HOME)</th>
                  <th className="px-4 py-3">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((st) => {
                  const edit = allocEdits[st.id] || { morningRouteId: '', afternoonRouteId: '' };
                  return (
                    <tr key={st.id}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{st.full_name}</div>
                        <div className="text-slate-500">{st.class_name}-{st.section} · {st.pickup_address}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={edit.morningRouteId}
                          onChange={(e) =>
                            setAllocEdits((prev) => ({
                              ...prev,
                              [st.id]: { ...edit, morningRouteId: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 border rounded-lg text-xs w-full max-w-xs"
                        >
                          <option value="">-- Unassigned --</option>
                          {morningRoutes.map((r) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={edit.afternoonRouteId}
                          onChange={(e) =>
                            setAllocEdits((prev) => ({
                              ...prev,
                              [st.id]: { ...edit, afternoonRouteId: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 border rounded-lg text-xs w-full max-w-xs"
                        >
                          <option value="">-- Unassigned --</option>
                          {afternoonRoutes.map((r) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => saveStudentAllocation(st.id)}
                          className="px-3 py-1.5 rounded-lg bg-sky-700 text-white font-semibold hover:bg-sky-800 cursor-pointer"
                        >
                          Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      {showAddVehicle && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateVehicle} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3">
            <h3 className="text-base font-bold">Register Vehicle</h3>
            <input required placeholder="Registration # (e.g. GJ-01-BX-9901)" value={vForm.registrationNumber} onChange={(e) => setVForm({ ...vForm, registrationNumber: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <select value={vForm.category} onChange={(e) => setVForm({ ...vForm, category: e.target.value })} className="px-3 py-2 border rounded-lg text-xs">
                <option value="SCHOOL_BUS">School Bus</option>
                <option value="PRIVATE_VAN">Private School Van</option>
              </select>
              <select value={vForm.ownershipType} onChange={(e) => setVForm({ ...vForm, ownershipType: e.target.value })} className="px-3 py-2 border rounded-lg text-xs">
                <option value="VENDOR_OWNED">Vendor Owned</option>
                <option value="SCHOOL_OWNED">School Owned</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Model" value={vForm.model} onChange={(e) => setVForm({ ...vForm, model: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required type="number" placeholder="Seating Capacity" value={vForm.seatingCapacity} onChange={(e) => setVForm({ ...vForm, seatingCapacity: Number(e.target.value) })} className="px-3 py-2 border rounded-lg text-xs" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddVehicle(false)} className="px-4 py-2 text-xs border rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs bg-sky-700 text-white rounded-lg font-semibold cursor-pointer">Create</button>
            </div>
          </form>
        </div>
      )}

      {showAddDriver && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateDriver} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3">
            <h3 className="text-base font-bold">Register Driver</h3>
            <input required placeholder="Driver Full Name" value={dForm.fullName} onChange={(e) => setDForm({ ...dForm, fullName: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Mobile Number" value={dForm.mobileNumber} onChange={(e) => setDForm({ ...dForm, mobileNumber: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required type="email" placeholder="Login Email" value={dForm.email} onChange={(e) => setDForm({ ...dForm, email: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="License Number" value={dForm.licenseNumber} onChange={(e) => setDForm({ ...dForm, licenseNumber: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required type="date" value={dForm.licenseValidity} onChange={(e) => setDForm({ ...dForm, licenseValidity: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
            </div>
            <select value={dForm.assignedVehicleId} onChange={(e) => setDForm({ ...dForm, assignedVehicleId: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs">
              <option value="">-- Optional Assigned Vehicle --</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration_number}</option>)}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddDriver(false)} className="px-4 py-2 text-xs border rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs bg-sky-700 text-white rounded-lg font-semibold cursor-pointer">Create</button>
            </div>
          </form>
        </div>
      )}

      {showAddRoute && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateRoute} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3">
            <h3 className="text-base font-bold">Create Independent Route & Stop Geofence</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Route Name" value={rForm.name} onChange={(e) => setRForm({ ...rForm, name: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <select value={rForm.direction} onChange={(e) => setRForm({ ...rForm, direction: e.target.value })} className="px-3 py-2 border rounded-lg text-xs">
                <option value="MORNING">MORNING (HOME → SCHOOL)</option>
                <option value="AFTERNOON">AFTERNOON (SCHOOL → HOME)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Starting Point" value={rForm.startingPoint} onChange={(e) => setRForm({ ...rForm, startingPoint: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required placeholder="Destination" value={rForm.destination} onChange={(e) => setRForm({ ...rForm, destination: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={rForm.assignedVehicleId} onChange={(e) => setRForm({ ...rForm, assignedVehicleId: e.target.value })} className="px-3 py-2 border rounded-lg text-xs">
                <option value="">-- Assign Vehicle --</option>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration_number}</option>)}
              </select>
              <select value={rForm.assignedDriverId} onChange={(e) => setRForm({ ...rForm, assignedDriverId: e.target.value })} className="px-3 py-2 border rounded-lg text-xs">
                <option value="">-- Assign Driver --</option>
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input required placeholder="Stop Name" value={rForm.stopName} onChange={(e) => setRForm({ ...rForm, stopName: e.target.value })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required type="number" step="0.0001" placeholder="Stop Lat" value={rForm.stopLat} onChange={(e) => setRForm({ ...rForm, stopLat: Number(e.target.value) })} className="px-3 py-2 border rounded-lg text-xs" />
              <input required type="number" min={50} max={250} placeholder="Geofence (m)" value={rForm.geofenceRadiusM} onChange={(e) => setRForm({ ...rForm, geofenceRadiusM: Number(e.target.value) })} className="px-3 py-2 border rounded-lg text-xs" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddRoute(false)} className="px-4 py-2 text-xs border rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs bg-sky-700 text-white rounded-lg font-semibold cursor-pointer">Save Route</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
