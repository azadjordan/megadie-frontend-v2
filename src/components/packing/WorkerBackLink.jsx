import { Link, useLocation } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { workerReturnTo } from '../../utils/packing';

export default function WorkerBackLink({ to }) {
  const location = useLocation();
  const destination = to || workerReturnTo(location);
  const recent = new URLSearchParams(destination.split('?')[1]).get('tab') === 'recent';
  const label = destination.startsWith('/packing/inventory/recent') ? 'recent inventory' :
    destination === '/packing/make-space' ? 'Organize Stock' : destination === '/packing/check-slots' ? 'Check Slots' : recent ? 'recent orders' : 'active orders';
  return <Link to={destination} state={{ restoreWorkScroll: true, waiting: Boolean(location.state?.waiting) }} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-700"><FiArrowLeft aria-hidden="true" />Back to {label}</Link>;
}
