import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useGetStockReturnPreviewQuery, useStartStockReturnMutation } from '../../features/packing/stockReturnApiSlice';
import { useGetPackingWorkersQuery } from '../../features/packing/packingApiSlice';
import PackingDialog from '../packing/PackingDialog';
import { packingPrimary, packingQuantity, packingSecondary } from '../../utils/packing';

export const returnField = 'mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base';

function quantitySummary(rows, quantity) {
  const totals = new Map();
  for (const row of rows) totals.set(row.unit, (totals.get(row.unit) || 0) + quantity(row));
  return [...totals].filter(([, count]) => count > 0).map(([unit, count]) => packingQuantity(count, unit)).join(', ') || 'None';
}

function AssignmentForm({ preview, workers, busy, onStart, onNoPicked, review }) {
  const [assigneeDraft, setAssignee] = useState(null);
  const [enterPartial, setEnterPartial] = useState(false);
  const [counts, setCounts] = useState({});
  const [custody, setCustody] = useState(false);
  const [discrepancy, setDiscrepancy] = useState(false);
  const [custodyNote, setCustodyNote] = useState('');
  const [stagingArea, setStagingArea] = useState('');
  const suggestedWorker = workers.some(worker => worker._id === preview.worker) ? preview.worker : workers.length === 1 ? workers[0]._id : '';
  const assignee = assigneeDraft ?? suggestedWorker;
  const useReserved = preview.canUseReserved && !enterPartial;
  const enterCounts = preview.manual && !useReserved;
  const needsCustody = !useReserved && preview.needsCustody !== false;
  const picked = row => {
    if (useReserved) return row.reserved;
    return enterCounts ? Number(counts[row.allocation] || 0) : row.picked;
  };
  const noPicked = preview.manual && !preview.out && !Object.values(counts).some(quantity => Number(quantity) > 0);
  const validCounts = !enterCounts || preview.rows.every(row => counts[row.allocation] !== undefined &&
    counts[row.allocation] !== '' && Number.isSafeInteger(picked(row)) && picked(row) >= 0 && picked(row) <= row.reserved);
  const canStart = !busy && !review && assignee && (!needsCustody || custody) && validCounts && preview.rows.some(row => picked(row) > 0) &&
    (!preview.out || (discrepancy && custodyNote.trim()));

  return <form onSubmit={event => {
    event.preventDefault();
    if (canStart) onStart({ assignee, confirmedCustody: custody, stagingArea, custodyNote,
      ...(useReserved ? { useReservedQuantities: true } : {}),
      ...(enterCounts ? { manualCounts: Object.fromEntries(preview.rows.map(row => [row.allocation, picked(row)])) } : {}),
      ...(preview.out ? { receivedWithDiscrepancy: true, confirmedNoneInTransit: true } : {}) });
  }} className="space-y-4">
    <label className="block text-sm font-semibold">Return assigned to
      <select className={returnField} value={assignee} onChange={event => setAssignee(event.target.value)} disabled={busy}>
        <option value="">Choose who will return the items</option>
        <option value="self">Do it myself</option>
        {workers.map(worker => <option key={worker._id} value={worker._id}>{worker.name}</option>)}
      </select>
    </label>
    <dl className="grid gap-3 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2">
      <div><dt className="text-slate-600">Physically return</dt><dd className="font-semibold">{quantitySummary(preview.rows, picked)}</dd></div>
      <div><dt className="text-slate-600">Release when finished</dt><dd className="font-semibold">{quantitySummary(preview.rows, row => row.reserved)}</dd></div>
    </dl>
    {preview.canUseReserved && <div className="space-y-2 text-sm">
      {useReserved && <p>Assigning confirms the whole carton is in the store and was packed from these reserved slots.</p>}
      <button type="button" className="min-h-11 font-semibold text-indigo-800 underline" disabled={busy}
        onClick={() => setEnterPartial(!enterPartial)}>{useReserved ? 'Only some items were picked' : 'Use all reserved quantities'}</button>
    </div>}
    {enterCounts ? <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Record quantities for the partial pick</legend>
      {preview.rows.map(row => <label key={row.allocation} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
        <span><strong>{row.sku} · {row.slot}</strong><span className="block text-slate-600">{packingQuantity(row.reserved, row.unit)} reserved</span></span>
        <input type="number" min={0} max={row.reserved} inputMode="numeric" required className={returnField + ' max-w-24'}
          aria-label={'Picked quantity for ' + row.sku + ' at ' + row.slot} value={counts[row.allocation] ?? ''}
          onChange={event => setCounts(previous => ({ ...previous, [row.allocation]: event.target.value }))} disabled={busy} />
      </label>)}
    </fieldset> : <details>
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">View {preview.rows.filter(row => picked(row)).length} return lines</summary>
      <ul className="divide-y divide-slate-100 text-sm">{preview.rows.filter(row => picked(row)).map(row => <li className="flex flex-wrap justify-between gap-2 py-2" key={row.allocation}>
        <span>{row.sku} · {row.slot}</span><strong>{packingQuantity(picked(row), row.unit)}</strong>
      </li>)}</ul>
    </details>}
    {preview.out && <div className="space-y-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
      <p>For a complete carton, record <strong>Returned to store</strong> in Delivery first. Use the discrepancy option when the shipment is back under your control and the customer kept none of these items.</p>
      <label className="flex items-start gap-2"><input type="checkbox" checked={discrepancy} disabled={busy} onChange={event => setDiscrepancy(event.target.checked)} />
        <span>Received with a discrepancy. No goods are still in transit or with the customer.</span></label>
      {discrepancy && <label className="block font-semibold">Custody note
        <textarea className={returnField + ' py-2'} rows={2} required maxLength={500} value={custodyNote} onChange={event => setCustodyNote(event.target.value)} disabled={busy} />
      </label>}
    </div>}
    {needsCustody ? <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={custody} onChange={event => setCustody(event.target.checked)} disabled={busy} />
      <span>Picking has stopped and I have verified who has the goods. Assigning will pause fulfillment.</span></label>
      : <p className="text-sm text-slate-600">Assigning pauses fulfillment. Reservations are released when the return is finished.</p>}
    <details>
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Set-aside location</summary>
      <label className="block text-sm font-semibold">Where to put goods that need review
        <input className={returnField} value={stagingArea} placeholder="Returns area" maxLength={100} onChange={event => setStagingArea(event.target.value)} disabled={busy} />
      </label>
    </details>
    <div className="flex flex-wrap gap-2">
      <button className={packingPrimary} disabled={!canStart}>{busy ? 'Assigning…' : 'Assign return'}</button>
      {onNoPicked && noPicked && <button type="button" className={packingSecondary} disabled={busy || review || (needsCustody && !custody)}
        onClick={onNoPicked}>Nothing was picked · continue cancellation</button>}
    </div>
  </form>;
}

export default function StockReturnAssignment({ orderId, onClose, onNoPicked }) {
  const navigate = useNavigate();
  const query = useGetStockReturnPreviewQuery(orderId, { refetchOnMountOrArgChange: true });
  const workers = useGetPackingWorkersQuery();
  const [start, { isLoading }] = useStartStockReturnMutation();
  const [error, setError] = useState('');
  const [needsReload, setNeedsReload] = useState(false);
  const writing = useRef(false);
  const preview = query.currentData?.data;

  async function assign(body) {
    if (writing.current || query.isFetching || needsReload) return;
    writing.current = true;
    try {
      const { data } = await start({ orderId, version: preview.version, ...body }).unwrap();
      onClose();
      navigate('/admin/returns/' + data.id);
    } catch (exception) {
      setError(exception?.data?.message || 'Could not confirm the assignment. Check the latest return.');
      setNeedsReload(true);
    } finally { writing.current = false; }
  }

  return <PackingDialog title="Assign return" onClose={onClose} busy={isLoading}>
    <div className="space-y-4">
      {preview && <p className="text-sm text-slate-600">{preview.orderNumber}</p>}
      {query.isError && <p role="alert" className="text-sm text-rose-800">{query.error?.data?.message || 'Could not load this order’s reservations.'}</p>}
      {!preview && !query.isError && <p role="status" className="text-sm">Loading return quantities…</p>}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      {(needsReload || query.isError) && <button type="button" className={packingSecondary} onClick={async () => {
        if (!(await query.refetch()).error) { setNeedsReload(false); setError(''); }
      }}>Check latest return</button>}
      {preview?.task ? <Link className={packingPrimary} to={'/admin/returns/' + preview.task} onClick={onClose}>View return</Link>
        : preview?.reason ? <p className="text-sm">{preview.reason}</p>
        : preview?.booking ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          Contact {preview.booking} to cancel the pickup, then clear the booking in Delivery before assigning the return.
        </p> : preview && <AssignmentForm key={preview.version} preview={preview} workers={workers.currentData?.data || []}
          busy={isLoading || query.isFetching} onStart={assign} review={needsReload || query.isError} onNoPicked={onNoPicked} />}
    </div>
  </PackingDialog>;
}
