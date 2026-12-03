import { STATUS_COLORS } from '../../lib/constants';

export default function StatusBadge({ value, className = '' }) {
  const colorClass = STATUS_COLORS[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${colorClass} ${className}`}
    >
      {value || 'Unknown'}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span
      title="Sample demonstration record"
      className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800"
    >
      DEMO
    </span>
  );
}
