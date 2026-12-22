import { useState } from 'react';
import PackingDialog from './PackingDialog';
import { packingSecondary } from '../../utils/packing';
import { lastChecked } from '../../utils/slotInspection';

export default function SlotInspectionPicker({ options, excluded = [], onSelect, onClose, busy, error }) {
  const [search, setSearch] = useState('');
  const matches = options.filter(slot => !excluded.includes(slot.id) &&
    slot.label.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 25);
  return <PackingDialog title="Find a slot" onClose={onClose} busy={busy}>
    <div className="space-y-3">
      <input className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base" aria-label="Search slot name"
        placeholder="Search slot name" value={search} onChange={event => setSearch(event.target.value)} autoFocus />
      {error && <p role="alert" className="text-sm text-amber-900">{error}</p>}
      <div className="divide-y divide-slate-100">
        {matches.map(slot => <div key={slot.id} className="flex items-center justify-between gap-3 py-3">
          <div><p className="font-semibold">{slot.label}</p><p className="text-xs text-slate-500">
            {slot.available ? lastChecked(slot.checkedAt) : 'Temporarily unavailable'}
          </p></div>
          <button className={packingSecondary} disabled={busy || !slot.available} onClick={() => onSelect(slot.id)}>Select</button>
        </div>)}
      </div>
      {!matches.length && <p className="text-sm text-slate-600">No matching slots.</p>}
    </div>
  </PackingDialog>;
}
