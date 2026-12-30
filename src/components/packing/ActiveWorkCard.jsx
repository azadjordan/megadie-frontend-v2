import OrderCreatedAt from './OrderCreatedAt';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiBox, FiCheckCircle, FiClock, FiRefreshCw, FiTruck } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { useSavePackingMutation } from '../../features/packing/packingApiSlice';
import { packingCartonReference, packingError, packingSecondary, subscribePackingNetwork, workerPrimary } from '../../utils/packing';
import DeliveryControls, { DeliveryContactActions } from './DeliveryControls';
import WorkerCompletionDialog from './WorkerCompletionDialog';

export default function ActiveWorkCard({ card, primary, refresh, returnTo, onNavigate }) {
  if (card.kind === 'return') return <article className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <p className="text-xs font-semibold text-indigo-700">Return to slots</p>
    <h3 className="break-words font-semibold">{card.label || card.orderNumber}</h3>
    <p className="text-sm text-slate-600">{card.progress.checked} of {card.progress.total} lines accounted for</p>
    {card.progress.issues > 0 && <p className="text-sm text-amber-900">{card.group === 'waiting' ? 'Waiting for admin' : 'An admin is needed on some lines'}</p>}
    <Link to={'/packing/returns/' + card.returnId} state={{ workReturnTo: returnTo, waiting: card.group === 'waiting' }} onClick={onNavigate}
      className={primary ? workerPrimary : packingSecondary}>{card.group === 'waiting' ? 'View return' : card.started ? 'Continue return' : 'Start return'}</Link>
  </article>;
  return <FulfillmentWorkCard card={card} primary={primary} refresh={refresh} returnTo={returnTo} onNavigate={onNavigate} />;
}

function FulfillmentWorkCard({ card, primary, refresh, returnTo, onNavigate }) {
  const [save, { isLoading }] = useSavePackingMutation();
  const [error, setError] = useState('');
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [confirmPacking, setConfirmPacking] = useState(false);
  const writing = useRef(false);
  const online = useSyncExternalStore(subscribePackingNetwork, () => navigator.onLine, () => true);
  const waiting = card.group === 'waiting';
  const actionStyle = primary ? workerPrimary : packingSecondary;
  const packing = card.kind === 'packing';
  const href = '/packing/' + (card.kind === 'delivery' ? 'deliveries/' : 'orders/') + card.orderId;
  const linkProps = { to: href, state: { workReturnTo: returnTo, waiting }, onClick: onNavigate };
  const Icon = waiting ? FiClock : packing ? FiBox : FiTruck;
  const label = packing ? (card.nextAction === 'continue_packing' ? 'Packing in progress' : 'Packing') : card.kind === 'handoff' ? 'Collection' : card.deliveryState === 'out' ? 'Out for delivery' : 'Delivery';
  async function markPacked() {
    if (writing.current || !online || needsRefresh || card.nextAction !== 'packed') return;
    if (card.workerEvidenceEnabled) { setConfirmPacking(true); return; }
    writing.current = true; setError('');
    try {
      await save({ orderId: card.orderId, action: 'packed', expectedRevision: card.version }).unwrap();
      toast.success('Packing complete.');
    } catch (err) { setError(packingError(err)); setNeedsRefresh(true); }
    finally { writing.current = false; }
  }
  async function checkLatest() {
    const result = await refresh();
    if (result.error) setError('Could not refresh. Check your connection and try again.');
    else { setNeedsRefresh(false); setError(''); }
  }
  return <article aria-label={card.customerName + ', carton ' + packingCartonReference(card)}
    className={'flex min-w-0 flex-col rounded-2xl border bg-white p-4 ' + (primary ? 'border-indigo-200 shadow-sm' : 'border-slate-200')}>
    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
      <p className={'flex items-center gap-1.5 font-semibold ' + (primary ? 'text-indigo-700' : 'text-slate-600')}>
        <Icon aria-hidden="true" className="h-4 w-4" />{label}</p>
      <span className="break-all text-slate-500">Carton {packingCartonReference(card)}</span>
    </div>
    <h3 className="mt-2 break-words text-xl font-semibold leading-snug text-slate-950">{card.customerName}</h3>
    {packing && card.handoff && <p className="break-words mt-1 text-sm font-medium text-slate-700">{card.handoff}</p>}
    <OrderCreatedAt value={card.createdAt} />
    {!waiting && <div className="mt-3 text-sm text-slate-700">
      {packing && card.summary?.pickedUnits > 0 ? <>
        <p className="font-semibold tabular-nums">{card.summary.pickedUnits} of {card.summary.totalUnits} units collected</p>
        <div role="progressbar" aria-label="Units collected" aria-valuemin={0} aria-valuemax={card.summary.totalUnits}
          aria-valuenow={card.summary.pickedUnits} className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-indigo-500" style={{ width: Math.min(100, 100 * card.summary.pickedUnits / card.summary.totalUnits) + '%' }} />
        </div>
      </> : card.totalItems != null && <p>{card.totalItems} {card.totalItems === 1 ? 'product' : 'products'} · {card.totalUnits} units</p>}
    </div>}
    {(waiting || !packing || card.needsHelp || card.nextAction === 'packed') &&
      <p className={'mt-2 text-sm leading-5 ' + (card.needsHelp ? 'text-amber-800' : 'text-slate-600')}>
        {card.nextAction === 'packed' && card.workerEvidenceEnabled ? 'Photograph the items before sealing, then the packed and labelled carton.' : card.message}
      </p>}
    {!waiting && card.kind === 'delivery' && card.delivery && <div className="mt-3"><p className="line-clamp-2 break-words text-sm leading-6 text-slate-600">{card.delivery.address || 'Saved map location'}</p><div className="mt-3"><DeliveryContactActions delivery={card.delivery} /></div></div>}
    <div className={waiting ? 'mt-2' : 'mt-auto pt-5'}>
      {waiting ? <Link {...linkProps} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-indigo-700">View details<FiArrowRight aria-hidden="true" /></Link>
        : packing ? <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{card.nextAction === 'packed' ? <><button type="button" className={actionStyle} disabled={isLoading || !online || needsRefresh} onClick={markPacked}><FiCheckCircle aria-hidden="true" />{isLoading ? 'Saving…' : 'Mark packed'}</button><Link {...linkProps} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-indigo-700">Review items<FiArrowRight aria-hidden="true" /></Link></>
          : <Link {...linkProps} className={actionStyle + ' w-full'}>{card.nextAction === 'start_packing' ? 'Start packing' : 'Continue packing'}<FiArrowRight aria-hidden="true" /></Link>}</div>
          : <><DeliveryControls primary={primary} task={card} onChanged={refresh} showStatus={false} /><Link {...linkProps} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-indigo-700">View delivery<FiArrowRight aria-hidden="true" /></Link></>}
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
    {needsRefresh && <button type="button" className={packingSecondary + ' mt-3'} disabled={isLoading || !online} onClick={checkLatest}><FiRefreshCw aria-hidden="true" />Check latest progress</button>}
    {confirmPacking && <WorkerCompletionDialog stage="packed" orderId={card.orderId} onClose={() => setConfirmPacking(false)}
      onSaved={() => { setConfirmPacking(false); refresh(); }} />}
  </article>;
}
