const STYLES: Record<string, string> = {
  SCHEDULED: 'bg-slate-100 text-slate-700 border-slate-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  PICKED_UP: 'bg-sky-50 text-sky-700 border-sky-200',
  PICKED_FROM_SCHOOL: 'bg-sky-50 text-sky-700 border-sky-200',
  DROPPED_AT_SCHOOL: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DROPPED_AT_HOME: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NOT_COMING: 'bg-orange-50 text-orange-700 border-orange-200',
  SELF: 'bg-violet-50 text-violet-700 border-violet-200',
  EXCEPTION: 'bg-rose-50 text-rose-700 border-rose-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ON_TRIP: 'bg-blue-50 text-blue-700 border-blue-200',
  MAINTENANCE: 'bg-amber-50 text-amber-700 border-amber-200',
  OPEN: 'bg-rose-50 text-rose-700 border-rose-200',
  ACKNOWLEDGED: 'bg-amber-50 text-amber-700 border-amber-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CRITICAL: 'bg-rose-600 text-white border-rose-700',
  HIGH: 'bg-rose-100 text-rose-800 border-rose-200',
  MEDIUM: 'bg-amber-100 text-amber-800 border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  MORNING: 'bg-amber-50 text-amber-800 border-amber-200',
  AFTERNOON: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

export function StatusBadge({ status }: { status?: string | null }) {
  const value = status || 'SCHEDULED';
  const cls = STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
}
