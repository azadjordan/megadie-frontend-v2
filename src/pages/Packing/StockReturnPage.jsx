import { useRef, useState, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import PackingDialog from '../../components/packing/PackingDialog';
import WorkerBackLink from '../../components/packing/WorkerBackLink';
import { returnField } from '../../components/admin/StockReturnAssignment';
import { useGetPackingWorkersQuery } from '../../features/packing/packingApiSlice';
import { useChangeStockReturnMutation, useGetReturnSlotsQuery, useGetStockReturnQuery } from '../../features/packing/stockReturnApiSlice';
import { packingQuantity, packingSecondary, subscribePackingNetwork, workerPrimary } from '../../utils/packing';
import useWorkClock from '../../hooks/useWorkClock';

const issueLabels = { full: 'Slot unavailable', missing: 'Quantity missing', damaged: 'Damaged goods' };
const dispositionLabels = { lost: 'Confirmed lost', damaged: 'Removed from sellable stock', never_picked: 'Verified on its original shelf' };
const resolutionOptions = {
  full: [['continue', 'Retry the assigned slot'], ['alternate', 'Authorize a different slot']],
  missing: [['continue', 'Found the goods'], ['lost', 'Confirm loss and adjust stock'], ['never_picked', 'Verified the goods were never picked']],
  damaged: [['continue', 'Goods confirmed fit to return'], ['damaged', 'Remove from sellable stock']],
};
const format = (quantity, line) => packingQuantity(quantity, line.unit);
const quantities = rows => rows.map(row => packingQuantity(row.quantity, row.unit)).join(', ');

function completionDeadline(task) {
  if (task.expiresAt) return task.expiresAt;
  // Also hide completed details and expire confirmations against older APIs.
  const completedAt = Date.parse(task.completedAt);
  if (!Number.isFinite(completedAt)) return new Date(0).toISOString();
  const day = 86400000, dubaiOffset = 4 * 3600000;
  return new Date(Math.floor((completedAt + dubaiOffset) / day) * day - dubaiOffset + 3 * day).toISOString();
}

function finishBreakdown(lines) {
  const totals = new Map();
  function count(label, unit, quantity) {
    if (!quantity) return;
    const key = label + ':' + unit;
    totals.set(key, { label, unit, quantity: (totals.get(key)?.quantity || 0) + quantity });
  }
  for (const line of lines) {
    count('Returned to the original slot', line.unit, line.returned);
    for (const destination of line.alternates) count('Moved to an alternate slot', line.unit, destination.returned);
    for (const resolution of line.resolutions) count(dispositionLabels[resolution.kind], line.unit, resolution.quantity);
  }
  return [...totals.values()];
}

function destinations(line) {
  const original = {
    slot: line.slot, label: line.slotLabel, quantity: line.originalLimit,
    returned: line.returned, previousReturned: line.previousReturned,
  };
  return [original, ...line.alternates].filter(destination => destination.quantity > 0);
}

function Destination({ line, place, onEdit, onSave, busy, canEdit }) {
  const blocked = line.issue?.slot === place.slot ? line.issue.quantity : 0;
  const usable = place.quantity - blocked;
  const complete = place.returned === place.quantity;
  const save = quantity => onSave({ action: 'quantity', allocation: line.allocation, slotId: place.slot, quantity });
  const available = place.returned < usable;
  return <div className="space-y-2 rounded-xl border border-slate-200 p-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><p className="font-semibold">{place.label}</p>
        <p className="text-sm text-slate-600">{format(place.returned, line)} returned of {format(place.quantity, line)}</p>
      </div>
      {complete && <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">Returned</span>}
    </div>
    {canEdit && <div className="flex flex-wrap gap-2">
      {complete ? <button className={packingSecondary} disabled={busy} onClick={() => save(place.previousReturned || 0)}>Undo</button> : <>
        {available && <button className={workerPrimary} disabled={busy} onClick={() => save(usable)}>Mark returned</button>}
        {usable > 0 && <button className={packingSecondary} disabled={busy} onClick={() => onEdit('quantity', line, place)}>Record quantity</button>}
        {available && !line.issue && <button className={packingSecondary} disabled={busy} onClick={() => onEdit('issue', line, place)}>Report issue</button>}
      </>}
    </div>}
  </div>;
}

function LineEditor({ mode, line, place, stagingArea, busy, onSave }) {
  const [quantity, setQuantity] = useState(mode === 'quantity' ? String(place.returned) : '');
  const [kind, setKind] = useState('');
  const [note, setNote] = useState('');
  const [staged, setStaged] = useState(false);
  const blocked = line.issue?.slot === place.slot ? line.issue.quantity : 0;
  const max = place.quantity - blocked - (mode === 'issue' ? place.returned : 0);
  const qty = Number(quantity);
  const validQty = quantity !== '' && Number.isSafeInteger(qty) && qty >= (mode === 'issue' ? 1 : 0) && qty <= max;
  const validIssue = mode !== 'issue' || (kind && (kind === 'missing' || staged));
  return <form className="space-y-4" onSubmit={event => {
    event.preventDefault();
    if (validQty && validIssue && !busy) onSave({ action: mode, allocation: line.allocation, slotId: place.slot,
      quantity: qty, ...(mode === 'issue' ? { kind, confirmedStaged: staged, note } : {}) });
  }}>
    <p className="font-semibold">{line.sku} · {place.label}</p>
    {mode === 'issue' && <label className="block text-sm font-semibold">What happened?
      <select required className={returnField} value={kind} disabled={busy} onChange={event => { setKind(event.target.value); setStaged(false); }}>
        <option value="">Choose an issue</option>{Object.entries(issueLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select>
    </label>}
    <label className="block text-sm font-semibold">{mode === 'quantity' ? 'Total returned to this slot' : 'Quantity affected'} · {line.unit}
      <input type="number" required inputMode="numeric" min={mode === 'issue' ? 1 : 0} max={max}
        className={returnField} value={quantity} onChange={event => setQuantity(event.target.value)} disabled={busy} />
    </label>
    {mode === 'issue' && <>
      {kind && kind !== 'missing' && <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
        <input type="checkbox" checked={staged} disabled={busy} onChange={event => setStaged(event.target.checked)} />
        <span>I labelled these goods with the carton and SKU and placed them in {stagingArea}.</span>
      </label>}
      <label className="block text-sm font-semibold">Note for the admin (optional)
        <textarea className={returnField + ' py-2'} rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} disabled={busy} />
      </label>
    </>}
    <button className={workerPrimary} disabled={busy || !validQty || !validIssue}>{mode === 'issue' ? 'Report issue' : 'Save quantity'}</button>
  </form>;
}

function IssueResolution({ line, busy, onSave }) {
  const [resolution, setResolution] = useState('');
  const [targetSlot, setTarget] = useState('');
  const [confirmedSpace, setSpace] = useState(false);
  const [note, setNote] = useState('');
  const alternate = resolution === 'alternate';
  const slots = useGetReturnSlotsQuery(undefined, { skip: !alternate, refetchOnMountOrArgChange: true });
  const valid = resolution && note.trim() && (!alternate || (targetSlot && confirmedSpace && !slots.isFetching && !slots.isError));
  return <form className="space-y-4" onSubmit={event => {
    event.preventDefault();
    if (valid && !busy) onSave({ action: 'resolve', allocation: line.allocation, resolution, targetSlot, confirmedSpace, note });
  }}>
    <p className="font-semibold">{line.sku} · {format(line.issue.quantity, line)} · {issueLabels[line.issue.kind]}</p>
    <label className="block text-sm font-semibold">Resolution
      <select className={returnField} value={resolution} onChange={event => setResolution(event.target.value)} disabled={busy}>
        <option value="">Choose how to resolve</option>{resolutionOptions[line.issue.kind].map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select>
    </label>
    {alternate && <>
      <label className="block text-sm font-semibold">Destination slot
        <select className={returnField} value={targetSlot} onChange={event => { setTarget(event.target.value); setSpace(false); }} disabled={busy || slots.isFetching}>
          <option value="">Choose an active slot</option>
          {(slots.currentData?.data || []).filter(slot => slot.id !== line.slot && slot.id !== line.issue.slot && slot.freeCbm > 0).map(slot => <option key={slot.id} value={slot.id}>{slot.label}</option>)}
        </select>
      </label>
      {slots.isError && <p role="alert" className="text-sm text-rose-800">Could not load slots. <button type="button" className="underline" onClick={slots.refetch}>Retry</button></p>}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmedSpace} disabled={busy} onChange={event => setSpace(event.target.checked)} />I verified there is physical space for these goods.</label>
    </>}
    <label className="block text-sm font-semibold">What did you verify?
      <textarea className={returnField + ' py-2'} rows={3} maxLength={500} required value={note} onChange={event => setNote(event.target.value)} disabled={busy} />
    </label>
    <button className={workerPrimary} disabled={busy || !valid}>Save resolution</button>
  </form>;
}

function Reassign({ busy, onSave }) {
  const workers = useGetPackingWorkersQuery();
  const [assignee, setAssignee] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  return <form className="space-y-4" onSubmit={event => {
    event.preventDefault();
    if (assignee && confirmed && !busy) onSave({ action: 'reassign', assignee, confirmedHandover: true });
  }}>
    <label className="block text-sm font-semibold">Return assigned to
      <select className={returnField} value={assignee} disabled={busy} onChange={event => setAssignee(event.target.value)}>
        <option value="">Choose an assignee</option><option value="self">Do it myself</option>
        {(workers.currentData?.data || []).map(worker => <option key={worker._id} value={worker._id}>{worker.name}</option>)}
      </select>
    </label>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} />
      <span>I verified custody and the new assignee knows which items were already moved.</span></label>
    <button className={workerPrimary} disabled={busy || !assignee || !confirmed}>Save assignment</button>
  </form>;
}

const actions = {
  finish: { title: 'Finish return', label: 'Finish & release', confirmation: 'confirmedRelease' },
  resume: { title: 'Resume fulfillment', label: 'Resume fulfillment', confirmation: 'confirmedResume', text: 'This order needs fresh reservations and a new packing assignment before delivery.' },
  withdraw: { title: 'Withdraw return', label: 'Withdraw return', confirmation: 'confirmedUntouched', text: 'Confirm no one has moved any goods for this return. The prior preparation or delivery work can then resume.' },
};

function ReturnGroup({ lines, grouping, canEdit, admin, active, busy, onEdit, onSave }) {
  const groups = new Map();
  for (const line of lines) {
    const name = grouping === 'slot' ? line.slotLabel : line.sku;
    groups.set(name, [...(groups.get(name) || []), line]);
  }
  return [...groups].sort(([first], [second]) => first.localeCompare(second, 'en', { numeric: true })).map(([name, rows]) =>
    <section key={name} aria-label={name} className="space-y-2">
      <h3 className="font-semibold text-slate-900">{name}</h3>
      {rows.map(line => <article key={line.allocation} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <div><p className="font-semibold">{line.sku} · {line.name}</p>
          <p className="text-sm text-slate-600">Original slot {line.slotLabel} · {format(line.quantity, line)} to account for</p></div>
        {destinations(line).map(place => <Destination key={place.slot} {...{ line, place, onEdit, onSave, busy, canEdit }} />)}
        {line.resolutions.map((entry, index) => <div key={index} className="flex flex-wrap items-center justify-between gap-1 text-sm text-slate-700">
          <p>{dispositionLabels[entry.kind]} · {format(entry.quantity, line)}</p>
          {admin && active && !line.issue && <button type="button" className={packingSecondary} disabled={busy}
            onClick={() => onEdit('reconsider', line, index)}>Reopen adjustment</button>}
        </div>)}
        {line.issue && <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          <p><strong>{issueLabels[line.issue.kind]}</strong> · {format(line.issue.quantity, line)} · {destinations(line).find(place => place.slot === line.issue.slot)?.label}</p>
          {line.issue.note && <p className="break-words">{line.issue.note}</p>}
          {admin ? <button type="button" className={packingSecondary} disabled={busy} onClick={() => onEdit('resolve', line)}>Review issue</button> : <p>Waiting for admin.</p>}
        </div>}
      </article>)}
    </section>);
}

function Reconsider({ line, index, busy, onSave }) {
  const [note, setNote] = useState('');
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault();
    if (note.trim() && !busy) onSave({ action: 'reconsider', allocation: line.allocation, resolutionIndex: index, note });
  }}>
    <p className="text-sm">The worker will need to account for this quantity again before finishing.</p>
    <label className="block text-sm font-semibold">Reason
      <textarea className={returnField + ' py-2'} rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} required disabled={busy} />
    </label>
    <button className={workerPrimary} disabled={busy || !note.trim()}>Reopen adjustment</button>
  </form>;
}

export default function StockReturnPage({ admin = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const userId = useSelector(state => state.auth.userInfo?._id);
  const query = useGetStockReturnQuery(id, { pollingInterval: 15000, skipPollingIfUnfocused: true,
    refetchOnMountOrArgChange: true, refetchOnReconnect: true, refetchOnFocus: true });
  const [change, { isLoading }] = useChangeStockReturnMutation();
  const [dialog, setDialog] = useState(null);
  const [grouping, setGrouping] = useState('slot');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [review, setReview] = useState(false);
  const [completion, setCompletion] = useState(null);
  const writing = useRef(false);
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const denied = [401, 403, 404].includes(query.error?.status);
  const task = denied ? null : (!admin && completion?.taskId === id ? completion.receipt : query.currentData?.data);
  const workerCompleted = !admin && task?.state === 'completed';
  const deadline = workerCompleted ? completionDeadline(task) : undefined;
  const now = useWorkClock(deadline);
  const busy = isLoading || query.isFetching || review || query.isError || !online;
  const active = task?.state === 'active';
  const canEdit = Boolean(active && task.assignee === userId);
  const orderPath = '/admin/orders/' + task?.orderId;
  const exit = admin ? '/admin/orders?work=returns' : '/packing';

  async function save(update) {
    if (busy || writing.current || !task) return;
    writing.current = true;
    setError('');
    try {
      const result = await change({ id, orderId: task.orderId, body: { version: task.version, ...update } }).unwrap();
      if (!admin && update.action === 'finish' && result?.data?.state === 'completed') {
        const { state, completedAt, expiresAt } = result.data;
        setCompletion({ taskId: id, receipt: { state, completedAt, expiresAt } });
      }
      setDialog(null);
      if (update.action === 'resume') navigate(orderPath + '?tab=stock');
      if (update.action === 'withdraw') navigate(orderPath);
    } catch (exception) {
      setError(exception?.data?.message || 'Could not confirm the save. Check the latest return before trying again.');
      setReview(true);
    } finally { writing.current = false; }
  }

  async function reload() {
    if (!(await query.refetch()).error) { setReview(false); setError(''); setDialog(null); }
  }

  if (workerCompleted || (!admin && task?.state === 'withdrawn')) {
    const expired = !workerCompleted || now >= +new Date(deadline);
    return <div className="mx-auto max-w-4xl space-y-5 pb-6">
      <WorkerBackLink to={expired ? undefined : '/packing?tab=recent'} />
      {expired ? <p role="status">This return is no longer available to your account.</p> :
        <section className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950" role="status">
          <h1 className="text-2xl font-semibold">Return completed</h1>
          <p className="text-sm">Your return was saved successfully. The reserved stock has been released.</p>
        </section>}
    </div>;
  }

  const term = search.trim().toLowerCase();
  const matches = task?.lines.filter(line => !term || [line.name, line.sku, line.slotLabel, ...line.alternates.map(slot => slot.label)]
    .some(value => value?.toLowerCase().includes(term))) || [];
  const openLine = task?.lines.find(line => line.allocation === dialog?.line?.allocation);
  const finished = Boolean(task?.summary.checked === task?.summary.total && task?.summary.issues === 0);
  const showError = error || (query.isError && !denied ? 'Could not refresh the return. Check the latest saved progress.' : '');
  const feedback = showError && <div role="alert" className="space-y-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
    <p>{showError}</p><button type="button" className={packingSecondary} onClick={reload} disabled={!online || query.isFetching}>Check latest return</button>
  </div>;
  const edit = (mode, line, place) => setDialog({ mode, line, place });
  const confirm = dialog && actions[dialog.mode];

  return <div className="mx-auto max-w-4xl space-y-5 pb-6">
    {admin ? <Link className={packingSecondary} to={exit}>Back to returns</Link> : <WorkerBackLink />}
    {denied ? <p role="status">This return is no longer available to your account.</p> :
      !task ? feedback || <p role="status">Loading return…</p> : <>
        <header className="space-y-2">
          <p className="text-sm text-slate-600">{task.carton} · {task.orderNumber}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{active ? 'Return to slots' : task.state === 'completed' ? 'Return completed' : 'Return withdrawn'}</h1>
          <p className="text-sm text-slate-600">Assigned to {task.assignedTo} · Authorized by {task.authorizedBy}</p>
          {task.completedAt && <p className="text-sm text-emerald-800">Finished by {task.completedBy} · {new Date(task.completedAt).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })}</p>}
          {admin && task.custodyNote && <p className="rounded-xl bg-slate-50 p-3 text-sm">Custody note · {task.custodyNote}</p>}
        </header>
        {!online && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Offline. Reconnect to record changes. Saved progress is shown.</p>}
        {!dialog && feedback}
        {admin && active && <div className="flex flex-wrap gap-2">
          <button className={packingSecondary} disabled={busy} onClick={() => edit('reassign')}>Change assignee</button>
          {task.canWithdraw && <button className={packingSecondary} disabled={busy} onClick={() => edit('withdraw')}>Withdraw return</button>}
          <Link className={packingSecondary} to={orderPath}>View order</Link>
        </div>}
        {task.state === 'completed' && <section className="space-y-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
          <p><strong>Reservations released</strong> · {quantities(task.releaseUnits)}</p>
          {admin && task.canResume && <div className="flex flex-wrap gap-2">
            <Link className={workerPrimary} to={orderPath + (task.billingReview ? '?tab=invoice' : '?tab=stock#close-order')}>{task.billingReview ? 'Review billing' : 'Review cancellation'}</Link>
            <button type="button" className={packingSecondary} disabled={busy} onClick={() => edit('resume')}>Resume fulfillment</button>
          </div>}
        </section>}
        <div className="space-y-2"><p className="text-sm font-semibold" aria-live="polite">{task.summary.checked} of {task.summary.total} lines accounted for{task.summary.issues > 0 && ' · ' + task.summary.issues + ' need help'}</p>
          <progress aria-label="Return progress" className="h-2 w-full accent-indigo-600" value={task.summary.checked} max={task.summary.total} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['slot', 'item'].map(value => <button type="button" key={value} className={grouping === value ? workerPrimary : packingSecondary}
            aria-pressed={grouping === value} onClick={() => setGrouping(value)}>By {value}</button>)}
          <input type="search" className={returnField + ' mt-0 sm:max-w-64'} aria-label="Find a SKU or slot" placeholder="Find a SKU or slot"
            value={search} onChange={event => setSearch(event.target.value)} />
        </div>
        {matches.length ? <ReturnGroup lines={matches} {...{ grouping, canEdit, admin, active, busy }} onEdit={edit} onSave={save} /> :
          <p className="text-sm text-slate-600">No matching SKU or slot.</p>}
        {canEdit && <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-sm text-slate-600">{task.summary.issues ? 'An open issue is waiting for admin.' :
            finished ? 'Every line is accounted for.' : 'Finish the remaining return lines.'}</p>
          <button type="button" className={workerPrimary} disabled={busy || !finished} onClick={() => edit('finish')}>Finish return</button>
        </footer>}
        {admin && task.activity?.length > 0 && <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Return activity</summary>
          <ol className="divide-y divide-slate-200">{[...task.activity].reverse().map((entry, index) => <li key={index} className="break-words py-2">
            <strong>{entry.name}</strong> · {entry.action.replaceAll('_', ' ')}
            {entry.quantity != null && ' · ' + entry.quantity}{entry.note && ' · ' + entry.note}
            <span className="block text-xs text-slate-500">{new Date(entry.at).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })}</span>
          </li>)}</ol></details>}
      </>}
    {dialog && task && <PackingDialog title={confirm?.title || ({ quantity: 'Record quantity', issue: 'Report issue', resolve: 'Review issue', reassign: 'Change assignee', reconsider: 'Reopen adjustment' })[dialog.mode]}
      busy={isLoading} onClose={() => setDialog(null)}>
      <div className="space-y-3">
        {feedback}
        {confirm ? <>
          <p className="text-sm">{confirm.text || 'Finishing releases the reserved stock authorized for this order. Any recorded transfers or approved adjustments are applied at the same time.'}</p>
          {dialog.mode === 'finish' && <dl className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
            {finishBreakdown(task.lines).map(row => <div className="flex flex-wrap justify-between gap-2" key={row.label + row.unit}>
              <dt>{row.label}</dt><dd className="font-semibold">{packingQuantity(row.quantity, row.unit)}</dd>
            </div>)}
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-2">
              <dt>Reservations to release</dt><dd className="font-semibold">{quantities(task.releaseUnits)}</dd>
            </div>
          </dl>}
          <button className={workerPrimary} disabled={busy || (dialog.mode === 'finish' && !finished)}
            onClick={() => save({ action: dialog.mode, [confirm.confirmation]: true })}>{confirm.label}</button>
        </> : dialog.mode === 'reassign' ? <Reassign busy={busy} onSave={save} /> :
          openLine && dialog.mode === 'reconsider' && openLine.resolutions[dialog.place] ? <Reconsider line={openLine} index={dialog.place} busy={busy} onSave={save} /> :
          openLine && dialog.mode === 'resolve' && openLine.issue ? <IssueResolution line={openLine} busy={busy} onSave={save} /> :
          openLine && dialog.place ? <LineEditor mode={dialog.mode} line={openLine} place={dialog.place} stagingArea={task.stagingArea} busy={busy} onSave={save} /> : null}
      </div>
    </PackingDialog>}
  </div>;
}
