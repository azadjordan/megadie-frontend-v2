import { FiTruck } from 'react-icons/fi';
import { adminDeliveryLabels, getAdminDeliveryAction } from '../../utils/adminOrderActions';

export default function OrderDeliveryActions({ order, onAction }) {
  const label = adminDeliveryLabels[getAdminDeliveryAction(order)];
  if (!label) return null;
  return <button type="button" onClick={onAction}
    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
    <FiTruck aria-hidden="true" />{label}
  </button>;
}
