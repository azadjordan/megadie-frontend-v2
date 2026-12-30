import { useState } from 'react';
import { FiPlus, FiSearch, FiTruck } from 'react-icons/fi';
import { packingPrimary, packingSecondary } from '../../utils/packing';
import { useGetCouriersQuery } from './couriersApiSlice';
import CourierEditor from './CourierEditor';

function matches(courier, search) {
  const text = search.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!text || [courier.name, courier.contactName].some(value => value?.toLowerCase().includes(text))) return true;
  if (!/^[+0-9 ().-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '971');
  return digits && [courier.phoneNumber, courier.whatsappNumber].some(number => number?.includes(digits));
}

function Contact({ courier }) {
  const { contactName, phoneNumber, whatsappNumber } = courier;
  const details = [contactName, phoneNumber, whatsappNumber && whatsappNumber !== phoneNumber && 'WhatsApp ' + whatsappNumber].filter(Boolean);
  return details.length ? <p className="mt-1 text-sm text-slate-600">{details.join(' · ')}</p> : null;
}

// Order forms supply onSelect(record). The directory supplies row actions instead.
export default function CourierSelector({ selected, onSelect, renderActions }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('active');
  const [adding, setAdding] = useState(false);
  const { data = [], isFetching, isError, refetch } = useGetCouriersQuery(undefined, { refetchOnMountOrArgChange: true });
  const results = data.filter(row => (status === 'all' || row.isActive === (status === 'active')) && matches(row, query));
  function created(row) {
    setAdding(false);
    setQuery('');
    setStatus('active');
    onSelect?.(row);
  }
  if (onSelect && selected) return <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
    <div className="min-w-0 flex-1 basis-48 break-words">
      <strong>{selected.name}</strong>
      <Contact courier={selected} />
    </div>
    <button type="button" className={packingSecondary} onClick={() => {
      setQuery('');
      onSelect(null);
      void refetch();
    }}>Change courier</button>
  </div>;
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <div className="relative min-w-0 basis-full sm:flex-1">
        <FiSearch className="absolute left-3 top-3.5 text-slate-400" aria-hidden="true" />
        <input type="search" onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} aria-label="Search couriers" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Search by name, contact or phone" className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-2 text-base" />
      </div>
      {!onSelect && <select aria-label="Courier status" value={status} onChange={e => setStatus(e.target.value)}
        className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm sm:flex-none">
        <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All couriers</option>
      </select>}
      <button type="button" className={packingPrimary} onClick={() => setAdding(true)}><FiPlus aria-hidden="true" /> Add courier</button>
    </div>
    {isError ? <div role="alert">Could not load couriers. <button type="button" className={packingSecondary} onClick={refetch}>Retry</button></div> :
      isFetching && !data.length ? <p role="status">Loading couriers…</p> :
      !results.length ? <div role="status" className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center text-slate-600">
        <FiTruck aria-hidden="true" className="mx-auto mb-3 h-7 w-7 text-slate-400" />
        {data.length ? 'No matching couriers.' : 'Add your first courier to start the directory.'}
      </div> :
      <ul className={'divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white ' + (onSelect ? 'max-h-64 overflow-y-auto' : '')}>
        {results.map(row => <li key={row._id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="min-w-0 flex-1 basis-48 break-words">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="min-w-0 text-slate-900">{row.name}</strong>
              {!onSelect && <span className={'rounded-full px-2 py-0.5 text-xs font-medium ' +
                (row.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600')}>{row.isActive ? 'Active' : 'Inactive'}</span>}
            </div>
            <Contact courier={row} />
            {!onSelect && row.notes && <details className="mt-1 text-sm text-slate-600"><summary className="cursor-pointer">Internal notes</summary>
              <p className="whitespace-pre-wrap">{row.notes}</p></details>}
          </div>
          {onSelect ? <button type="button" className={packingSecondary} aria-label={'Select ' + row.name} onClick={() => onSelect(row)}>Select</button> : renderActions(row)}
        </li>)}
      </ul>}
    {adding && <CourierEditor onClose={() => setAdding(false)} onSaved={created} />}
  </div>;
}
