import { useEffect, useState } from 'react';
import { FiPlus, FiCheck, FiBox } from 'react-icons/fi';
import PackingDialog from './PackingDialog';
import SlotInspectionPicker from './SlotInspectionPicker';
import { useGetInspectionOverviewQuery, useSearchInspectionProductsQuery } from '../../features/packing/slotInspectionApiSlice';
import { workerPrimary, packingSecondary } from '../../utils/packing';
import { moveError } from '../../utils/makeSpace';

const inputClass = 'min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base';
const validQuantity = value => value !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0;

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
  const [selected, setSelected] = useState(null);
  const [quantity, setQuantity] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useSearchInspectionProductsQuery({ id: inspectionId, q: term }, { skip: !term || selected !== null });
  const alreadyListed = selected && items.some(item => item.productId === selected.productId);
  return <PackingDialog title="Add product" onClose={onClose}>
    <div className="space-y-4">
      {selected ? <>
        <ProductIdentity product={selected} />
        <label className="block text-sm font-medium">Total quantity found · {selected.unit || 'units'}
          <input autoFocus className={inputClass + ' mt-1'} type="number" inputMode="numeric" min="1" step="1" value={quantity}
            onChange={event => setQuantity(event.target.value)} />
        </label>
        {alreadyListed && <p className="text-sm text-slate-600">This product is already listed. Its actual quantity will be updated.</p>}
        <button className={workerPrimary + ' w-full'} disabled={!validQuantity(quantity) || Number(quantity) < 1}
          onClick={() => onAdd({ ...selected, quantity: String(Number(quantity)) })}>Add to slot</button>
        <button className={packingSecondary + ' w-full'} onClick={() => setSelected(null)}>Search again</button>
      </> : <>
        <input autoFocus className={inputClass} aria-label="Search for a product" placeholder="Search name, colour or SKU"
          value={search} onChange={event => setSearch(event.target.value)} />
        {query.isFetching && <p role="status" className="text-sm text-slate-500">Searching…</p>}
        {query.isError && <p role="alert" className="text-sm text-amber-900">{moveError(query.error)}</p>}
        <div className="divide-y divide-slate-100">
          {term === search.trim() && query.currentData?.map(product => <button key={product.productId} type="button"
            className="flex min-h-14 w-full items-center gap-3 py-3 text-left hover:bg-slate-50"
            onClick={() => {
              setSelected(product);
              setQuantity(items.find(item => item.productId === product.productId)?.quantity || '');
            }}><ProductIdentity product={product} /><FiPlus className="shrink-0 text-indigo-600" /></button>)}
        </div>
        {term && term === search.trim() && query.isSuccess && !query.currentData?.length && <p className="text-sm text-slate-500">No matching products.</p>}
        <button className={packingSecondary + ' w-full'} onClick={onUnknown}>Can't identify a product</button>
      </>}
    </div>
  </PackingDialog>;
}

function initialRows(shelf) {
  const rows = shelf.draft?.length ? shelf.draft : shelf.expected;
  return rows.map(item => ({ ...item, quantity: String(item.quantity) }));
}

function differences(shelf, rows) {
  const expected = new Map(shelf.expected.map(item => [item.productId, item.quantity]));
  return rows.filter(item => Number(item.quantity) !== (expected.get(item.productId) || 0))
    .map(item => ({ ...item, previous: expected.get(item.productId) || 0 }));
}

function SlotCard({ shelf, rows, editing, confirmed, busy, canLink, onEdit, onChange, onAdd, onConfirm, onUnknown, onLink }) {
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-2xl font-bold tracking-tight">{shelf.label}</h2>
      {confirmed && <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700"><FiCheck /> Checked</span>}
    </div>
    {!rows.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">This slot is recorded as empty.</p>}
    <div className="divide-y divide-slate-100">
      {rows.map(product => {
        const recorded = shelf.expected.find(item => item.productId === product.productId)?.quantity || 0;
        return <div key={product.productId} className="flex items-center gap-3 py-3">
          <ProductIdentity product={product} />
          {editing && !confirmed ? <label className="w-24 shrink-0 text-right text-xs text-slate-500">
            Recorded {recorded}
            <input className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-right text-lg font-semibold tabular-nums"
              type="number" min="0" step="1" inputMode="numeric" value={product.quantity}
              disabled={busy} aria-label={'Actual quantity for ' + product.name}
              onChange={event => onChange(product.productId, event.target.value)} />
          </label> : <div className="shrink-0 text-right"><strong className="text-xl tabular-nums">{product.quantity}</strong>
            <p className="text-xs text-slate-500">{product.unit || 'units'}</p></div>}
        </div>;
      })}
    </div>
    {confirmed ? <button className={packingSecondary + ' w-full'} disabled={busy} onClick={onEdit}>Review contents</button> :
      editing ? <div className="space-y-2">
        <button className={packingSecondary + ' w-full'} disabled={busy} onClick={onAdd}><FiPlus /> Add product</button>
        <button className={workerPrimary + ' w-full'} disabled={busy || rows.some(item => !validQuantity(item.quantity))}
          onClick={onConfirm}>Confirm contents</button>
        <div className="flex flex-wrap justify-center gap-2">
          <button className="min-h-11 px-2 text-sm font-medium text-indigo-700 disabled:opacity-50" disabled={busy || !canLink} onClick={onLink}>Check another slot</button>
          <button className="min-h-11 px-2 text-sm font-medium text-slate-600 disabled:opacity-50" disabled={busy} onClick={onUnknown}>Can't identify a product</button>
        </div>
      </div> : <div className="space-y-2">
        <button className={workerPrimary + ' w-full'} disabled={busy} onClick={onConfirm}>{rows.length ? 'Contents match' : 'Confirm empty'}</button>
        <button className={packingSecondary + ' w-full'} disabled={busy} onClick={onEdit}>{rows.length ? 'Correct contents' : 'Add product found'}</button>
      </div>}
    </section>;
}

export default function SlotInspectionEditor({ inspection, busy, send, guided = false }) {
  const [drafts, setDrafts] = useState({});
  const [editing, setEditing] = useState(() => new Set(inspection.shelves.filter(shelf =>
    differences(shelf, initialRows(shelf)).length).map(shelf => shelf.slotId)));
  const [confirmed, setConfirmed] = useState(new Set());
  const [productSlot, setProductSlot] = useState(null);
  const [linking, setLinking] = useState(false);
  const [review, setReview] = useState(false);
  const [pause, setPause] = useState(null);
  const overview = useGetInspectionOverviewQuery(undefined, { skip: !linking, refetchOnMountOrArgChange: true });
  const shelves = inspection.shelves;
  const rowsFor = shelf => drafts[shelf.slotId] || initialRows(shelf);
  const allValid = shelves.every(shelf => rowsFor(shelf).every(item => validQuantity(item.quantity)));
  const sheets = shelves.map(shelf => ({ slotId: shelf.slotId, items: rowsFor(shelf).map(item => ({
    productId: item.productId, sku: item.sku, quantity: Number(item.quantity),
  })) }));
  const changes = shelves.flatMap(shelf => differences(shelf, rowsFor(shelf)).map(item => ({ ...item, slot: shelf.label })));
  const allConfirmed = shelves.every(shelf => confirmed.has(shelf.slotId));

  const current = shelves.find(shelf => !confirmed.has(shelf.slotId));
  const first = current === shelves[0];
  const [stop, setStop] = useState(false);

  function changeRows(shelf, next) {
    setDrafts(current => ({ ...current, [shelf.slotId]: next }));
    setConfirmed(current => new Set([...current].filter(key => key !== shelf.slotId)));
  }

  function edit(shelf) {
    setEditing(current => new Set([...current, shelf.slotId]));
    setConfirmed(current => new Set([...current].filter(key => key !== shelf.slotId)));
  }

  async function complete() {
    if (!allValid || busy) return;
    setReview(false);
    await send({ action: 'complete', sheets });
  }

  function confirm(shelf) {
    const next = new Set([...confirmed, shelf.slotId]);
    setConfirmed(next);
    if (shelves.every(row => next.has(row.slotId)) && allValid) {
      if (changes.length) setReview(true);
      else complete();
    }
  }

  async function pauseCheck() {
    // Keep incomplete input out of saved inventory; the affected shelf stays
    // protected and must be checked again before any correction is applied.
    const followup = new Set(pause?.slotId ? [pause.slotId] : []);
    const safeSheets = shelves.map(shelf => {
      const expected = new Map(shelf.expected.map(item => [item.productId, item.quantity]));
      return { slotId: shelf.slotId, items: rowsFor(shelf).map(item => {
        if (!validQuantity(item.quantity)) followup.add(shelf.slotId);
        return { productId: item.productId, sku: item.sku,
          quantity: validQuantity(item.quantity) ? Number(item.quantity) : (expected.get(item.productId) || 0) };
      }) };
    });
    setPause(null);
    await send({ action: 'pause', sheets: safeSheets, identificationSlots: [...followup] });
  }

  return <div className="space-y-4">
    <p className="text-sm text-slate-600">Check the printed slot label, then count everything inside it.</p>
    {guided && current && <p className="text-sm font-medium text-indigo-700">
      {first ? 'Destination' : current === shelves[1] ? 'Source' : 'Linked slot'} · {shelves.indexOf(current) + 1} of {shelves.length}
    </p>}
    {(guided && current ? [current] : shelves).map(shelf => <SlotCard key={shelf.slotId} shelf={shelf} rows={rowsFor(shelf)} editing={editing.has(shelf.slotId)}
      confirmed={confirmed.has(shelf.slotId)} busy={busy} canLink={allValid} onEdit={() => edit(shelf)}
      onChange={(productId, quantity) => changeRows(shelf, rowsFor(shelf).map(item => item.productId === productId ? { ...item, quantity } : item))}
      onAdd={() => setProductSlot(shelf)} onConfirm={() => confirm(shelf)} onUnknown={() => setPause({ slotId: shelf.slotId })}
      onLink={() => setLinking(true)} />)}
    {guided && first && shelves.length === 2 && !editing.size && <button className={packingSecondary + ' w-full'}
      disabled={busy} onClick={() => setStop(true)}>Won’t fit or hard to pick</button>}
    {stop && <PackingDialog title="Leave stock in place" onClose={() => setStop(false)} busy={busy}>
      <div className="space-y-3">
        <p>Did you check every product in {shelves[0].label}?</p>
        <button className={workerPrimary + ' w-full'} disabled={busy} onClick={() => {
          setStop(false); send({ action: 'destination_only', sheets: [sheets[0]] });
        }}>Yes, counts match. Save this slot only</button>
        <button className={packingSecondary + ' w-full'} disabled={busy} onClick={() => {
          setStop(false); send({ action: 'does_not_fit' });
        }}>Skip without saving a check</button>
      </div>
    </PackingDialog>}
    {guided && !first && current && <button className={packingSecondary} disabled={busy}
      onClick={() => setConfirmed(new Set())}>Review previous slot</button>}
    {allConfirmed && <button className={workerPrimary + ' w-full'} disabled={busy || !allValid}
      onClick={() => changes.length ? setReview(true) : complete()}>{changes.length ? 'Review corrections' : 'Save inspection'}</button>}
    <button className={packingSecondary + ' w-full'} disabled={busy} onClick={() => setPause({})}>Pause check</button>
    {productSlot && <ProductPicker inspectionId={inspection.id} items={rowsFor(productSlot)} onClose={() => setProductSlot(null)}
      onUnknown={() => { setPause({ slotId: productSlot.slotId }); setProductSlot(null); }}
      onAdd={product => {
        const existing = rowsFor(productSlot);
        changeRows(productSlot, existing.some(item => item.productId === product.productId)
          ? existing.map(item => item.productId === product.productId ? product : item) : [...existing, product]);
        setProductSlot(null);
      }} />}
    {linking && <SlotInspectionPicker options={overview.currentData?.options || []} excluded={shelves.map(shelf => shelf.slotId)}
      busy={busy || overview.isFetching} error={overview.isError ? moveError(overview.error) : ''}
      onClose={() => setLinking(false)} onSelect={async slotId => {
        setLinking(false);
        await send({ action: 'add_slot', slotId, sheets });
      }} />}
    {review && <PackingDialog title="Review corrections" busy={busy} onClose={() => setReview(false)}
      footer={<button className={workerPrimary + ' w-full'} disabled={busy || !allValid} onClick={complete}>Save corrections</button>}>
      <div className="divide-y divide-slate-100">
        {changes.map(item => <div key={item.slot + item.productId} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0"><p className="text-xs text-slate-500">{item.slot}</p>
            <p className="break-words text-sm font-semibold">{item.name}</p></div>
          <strong className="shrink-0 tabular-nums">{item.previous} → {item.quantity}</strong>
        </div>)}
      </div>
      <button className={packingSecondary + ' mt-3 w-full'} disabled={busy} onClick={() => {
        setConfirmed(new Set()); setReview(false);
      }}>Edit quantities</button>
    </PackingDialog>}
    {pause && <PackingDialog title={pause.slotId ? 'Needs identification' : 'Pause check'} busy={busy} onClose={() => setPause(null)}
      footer={<button className={workerPrimary + ' w-full'} disabled={busy} onClick={pauseCheck}>Pause inspection</button>}>
      <p className="text-sm text-slate-700">{pause.slotId ? 'Ask for help identifying the product through WhatsApp. You can continue other work and return to this slot later.' : guided ? 'Recheck both slots when you resume. Unresolved counts will be saved in Check Slots.' : 'Your unfinished check will be saved. Recheck the physical contents when you resume.'}</p>
    </PackingDialog>}
  </div>;
}
