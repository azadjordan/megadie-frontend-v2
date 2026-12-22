import { FiTruck } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { adminDeliveryLabels, getAdminDeliveryAction } from '../../utils/adminOrderActions';

export default function OrderDeliveryActions({ order, onAction }) {
  if (order.stockReturn?.task) return <Link to={'/admin/returns/' + order.stockReturn.task}
    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">View return</Link>;
  const action = getAdminDeliveryAction(order);
  const label = action === 'fulfillment' ? 'Delivery options' : adminDeliveryLabels[action];
  if (!label) return null;
  return <button type="button" onClick={onAction}
    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
    <FiTruck aria-hidden="true" />{label}
  </button>;
}
