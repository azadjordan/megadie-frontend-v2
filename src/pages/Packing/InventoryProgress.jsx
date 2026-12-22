export default function InventoryProgress({ completed, target, label }) {
  if (!target) return <p className="text-sm text-slate-600">No moves required today. You can still organize stock.</p>;
  const value = Math.min(completed, target);
  return <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
    <div className="flex items-center justify-between gap-3">
      <h3 className="font-medium text-slate-600">Today's progress</h3>
      <strong className="text-lg tabular-nums">{completed} / {target}</strong>
    </div>
    <div className="h-2 rounded-full bg-slate-100" role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={target} aria-valuenow={value}>
      <div className="h-full rounded-full bg-emerald-500" style={{ width: (100 * value / target) + '%' }} />
    </div>
  </section>;
}
