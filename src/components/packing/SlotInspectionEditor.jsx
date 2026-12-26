import { useEffect, useRef, useState } from 'react';
import { FiPlus, FiCheck, FiBox, FiX } from 'react-icons/fi';
import PackingDialog from './PackingDialog';
import SlotInspectionPicker from './SlotInspectionPicker';
import { useGetInspectionOverviewQuery, useSearchInspectionProductsQuery } from '../../features/packing/slotInspectionApiSlice';
import { workerPrimary, packingSecondary } from '../../utils/packing';
import { moveError } from '../../utils/makeSpace';

const inputClass = 'min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base';
export function ProductIdentity({ product }) {
  return <div className="flex min-w-0 flex-1 items-center gap-3">
    {product.image ? <img src={product.image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover" /> :
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400"><FiBox aria-hidden="true" /></span>}
    <div className="min-w-0">
      <p className="break-words text-sm font-semibold text-slate-900">{product.name || product.sku}</p>
      <p className="break-words text-xs text-slate-500">{product.sku}</p>
    </div>
  </div>;
}

function ProductPicker({ inspectionId, items, onAdd, onClose, onUnknown }) {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useSearchInspectionProductsQuery({ id: inspectionId, q: term }, { skip: !term });
  return <PackingDialog title="Add product" onClose={onClose}>
    <div className="space-y-4">
        <input autoFocus className={inputClass} aria-label="Search for a product" placeholder="Search name, colour or SKU"
          value={search} onChange={event => setSearch(event.target.value)} />
        {query.isFetching && <p role="status" className="text-sm text-slate-500">Searching…</p>}
        {query.isError && <p role="alert" className="text-sm text-amber-900">{moveError(query.error)}</p>}
        <div className="divide-y divide-slate-100">
          {term === search.trim() && query.currentData?.map(product => <button key={product.productId} type="button"
            className="flex min-h-14 w-full items-center gap-3 py-3 text-left hover:bg-slate-50"
            disabled={items.some(row => row.productId === product.productId)}
            onClick={() => onAdd(product)}><ProductIdentity product={product} />
            {items.some(row => row.productId === product.productId) ? 'Already listed' : <FiPlus className="shrink-0" />}</button>)}
        </div>
        {term && term === search.trim() && query.isSuccess && !query.currentData?.length && <p className="text-sm text-slate-500">No matching products.</p>}
        <button className={packingSecondary + ' w-full'} onClick={onUnknown}>Can't identify a product</button>

    </div>
  </PackingDialog>;
}

function valid(row) {
  return /^\d+$/.test(row.value) && Number.isSafeInteger(Number(row.value)) && (!row.added || Number(row.value) > 0);
}

function initialRows(shelf) {
  const expected = new Set(shelf.expected.map(item => item.productId));
  const drafts = shelf.draft || [];
  return [...shelf.expected, ...drafts.filter(item => !expected.has(item.productId))].map(item => {
    const draft = drafts.find(d => d.productId === item.productId);
    return { ...item, added: !expected.has(item.productId),
      value: draft?.decision ? String(draft.quantity) : '', decision: draft?.decision || '' };
  });
}

function CountRow({ row, busy, change, remove }) {
  const field = useRef(null);
  const warning = row.decision === 'different';
  const corrected = row.decision === 'confirmed';
  const match = row.decision === 'match';
  const tone = match ? 'border-emerald-200 bg-emerald-50' : warning || corrected ?
    'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white';
  function validate() {
    if (!row.value || corrected || match) return;
    if (!valid(row)) return change({ decision: 'invalid' });
    change({ decision: !row.added && Number(row.value) === row.quantity ? 'match' : 'different' });
  }
  return <div className={'rounded-2xl border p-3 ' + tone}>
    <div className="flex items-center gap-2">
      <ProductIdentity product={row} />
      <label className="w-20 shrink-0 text-center text-xs font-medium text-slate-600">
        <input ref={field} type="text" inputMode="numeric" autoComplete="off" enterKeyHint="done" placeholder="—"
          className="mb-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-1 text-center text-xl font-semibold text-slate-900"
          aria-label={'Actual quantity for ' + row.name} disabled={busy} value={row.value}
          onChange={event => change({ value: event.target.value, decision: '' })}
          onBlur={validate} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
          }} />
        {row.unit || 'units'}
        {(match || corrected) && <span role="status" className={'flex items-center justify-center gap-1 ' + (match ? 'text-emerald-800' : 'text-amber-900')}>
          <FiCheck />{match ? 'Checked' : 'Confirmed'}</span>}
      </label>
    </div>
    {row.decision === 'invalid' && <p role="alert" className="text-sm text-red-700">
      Enter a whole number of {row.added ? '1' : '0'} or more.</p>}
    {warning && <div className="mt-3 flex items-center gap-2">
      <strong role="status" className="flex-1 text-sm text-amber-900">Are you sure?</strong>
      <button disabled={busy} aria-label={'Confirm ' + row.value + ' for ' + row.name}
        className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-700 text-xl text-white"
        onClick={() => change({ decision: 'confirmed' })}><FiCheck /></button>
      <button disabled={busy} aria-label={'Recount ' + row.name}
        className="grid h-12 w-12 place-items-center rounded-xl border border-red-200 bg-white text-xl text-red-800"
        onClick={() => {
          change({ value: '', decision: '' });
          field.current.focus({ preventScroll: true });
        }}><FiX /></button>
    </div>}
    {row.added && <button className="min-h-11 text-sm text-red-700" disabled={busy} onClick={remove}>Remove product</button>}
  </div>;
}

const answered = row => valid(row) && ['match', 'confirmed'].includes(row.decision);

export default function SlotInspectionEditor({ inspection, busy, send, guided = false, staged = false }) {
  const shelves = inspection.shelves;
  const [lists, setLists] = useState(() => shelves.map(initialRows));
  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState('');
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState(false);
  const [pause, setPause] = useState(null);
  const [stop, setStop] = useState(false);
  const overview = useGetInspectionOverviewQuery(undefined, { skip: !linking, refetchOnMountOrArgChange: true });
  const shelf = shelves[index];
  const rows = lists[index];
  const last = index === shelves.length - 1;
  const ready = rows.every(answered);
  const visible = rows.filter(row => filter.toLowerCase().trim().split(/\s+/).every(word =>
    [row.name, row.sku, row.size, row.unit].join(' ').toLowerCase().includes(word)));
  function update(next) {
    setLists(prev => prev.map((list, i) => i === index ? next(list) : list));
  }
  function navigate(i) {
    setFilter('');
    setIndex(i);
    window.scrollTo(0, 0);
  }
  function sheets() {
    return lists.map((list, i) => ({ slotId: shelves[i].slotId,
      items: list.filter(valid).map(row => ({ productId: row.productId, sku: row.sku,
        quantity: Number(row.value), decision: row.decision })) }));
  }
  function next() {
    if (busy || !ready) return;
    if (!last) return navigate(index + 1);
    if (lists.every(list => list.every(answered))) send({ action: staged ? 'save_slot' : 'complete', sheets: sheets() });
  }
  function pauseCheck() {
    const identificationSlots = shelves.filter((s, i) => s.slotId === pause.slotId ||
      lists[i].some(row => !valid(row) && (row.added || row.value !== ''))).map(s => s.slotId);
    setPause(null);
    send({ action: 'pause', sheets: sheets(), identificationSlots });
  }
  const incompleteEntry = lists.some(list => list.some(row => (row.added || row.value !== '') && !valid(row)));
  const cleanDestination = ready && rows.every(row => row.decision === 'match');
  const untouched = lists.every(list => list.every(row => !row.added && !row.value));
  return <div className="space-y-4">
    {guided && <p className="text-sm font-medium text-indigo-700">
      {index === 0 ? 'Destination' : index === 1 ? 'Source' : 'Linked slot'} · {index + 1} of {shelves.length}
    </p>}
    <section key={shelf.slotId} className="space-y-3">
      <h2 className="text-2xl font-bold">Check {shelf.label.replace(/-AE1$/, '')}</h2>
      <p className="text-sm text-slate-600">Enter each count. Use 0 for missing stock.</p>
      {(rows.length >= 5 || filter) && <input className={inputClass} type="search" aria-label="Find a product in this slot"
        placeholder="Find a product" value={filter} onChange={event => setFilter(event.target.value)} />}
      {!rows.length && <p>Is this slot empty?</p>}
      {visible.map(row => <CountRow key={row.productId} row={row} busy={busy}
        change={patch => update(list => list.map(r => r.productId === row.productId ? { ...r, ...patch } : r))}
        remove={() => update(list => list.filter(r => r.productId !== row.productId))} />)}
      {filter && <button className={packingSecondary} onClick={() => setFilter('')}>Show all products</button>}
      <button className={packingSecondary + ' w-full'} disabled={busy} onClick={() => setAdding(true)}><FiPlus /> Add product</button>
      <div className="flex flex-wrap justify-center gap-2 text-sm font-medium">
        <button className="min-h-11 px-2 text-indigo-700" disabled={busy || incompleteEntry} onClick={() => setLinking(true)}>{staged ? 'Link another slot in Check Slots' : 'Check another slot'}</button>
        <button className="min-h-11 px-2 text-slate-600" disabled={busy} onClick={() => setPause({ slotId: shelf.slotId })}>Can't identify a product</button>
      </div>
      <button className={workerPrimary + ' w-full'} disabled={busy || !ready} onClick={next}>
        {staged ? 'Save ' + shelf.label.replace(/-AE1$/, '') : rows.length ? 'Next' : 'Confirm empty'}</button>
    </section>
    {index > 0 && <button disabled={busy} className={packingSecondary} onClick={() => navigate(index - 1)}>Review previous slot</button>}
    {guided && index === 0 && shelves.length === 2 && (untouched || (cleanDestination && !lists[1].some(row => row.value || row.added))) &&
      <button className={packingSecondary + ' w-full'} disabled={busy} onClick={() => setStop(true)}>Won’t fit or hard to pick</button>}
    {stop && <PackingDialog title="Leave stock in place" onClose={() => setStop(false)} busy={busy}>
      {cleanDestination && <button className={workerPrimary + ' w-full'} disabled={busy}
        onClick={() => { setStop(false); send({ action: 'destination_only', sheets: [sheets()[0]] }); }}>Save destination only</button>}
      <button className={packingSecondary + ' w-full'} disabled={busy}
        onClick={() => { setStop(false); send({ action: 'does_not_fit' }); }}>Skip without saving a check</button>
    </PackingDialog>}
    <button className={packingSecondary + ' w-full'} disabled={busy} onClick={() => setPause({})}>Pause check</button>
    {adding && <ProductPicker inspectionId={inspection.id} items={rows} onClose={() => setAdding(false)}
      onUnknown={() => { setPause({ slotId: shelf.slotId }); setAdding(false); }}
      onAdd={product => {
        update(list => [{ ...product, added: true, value: '', decision: '' }, ...list]);
        setFilter(''); setAdding(false);
        window.scrollTo(0, 0);
      }} />}
    {linking && <SlotInspectionPicker options={overview.currentData?.options || []} excluded={shelves.map(s => s.slotId)}
      busy={busy || overview.isFetching} error={overview.isError ? moveError(overview.error) : ''}
      onClose={() => setLinking(false)} onSelect={slotId => {
        setLinking(false);
        send({ action: 'add_slot', slotId, sheets: sheets() });
      }} />}
    {pause && <PackingDialog title={pause.slotId ? 'Needs identification' : 'Pause check'} busy={busy} onClose={() => setPause(null)}
      footer={<button className={workerPrimary + ' w-full'} disabled={busy} onClick={pauseCheck}>Pause inspection</button>}>
      <p>{pause.slotId ? 'Ask for help on WhatsApp. ' : ''}Leave stock in place. Recount when you resume.</p>
    </PackingDialog>}
  </div>;
}
