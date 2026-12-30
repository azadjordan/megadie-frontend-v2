import { useState } from 'react';
import { toast } from 'react-toastify';
import CourierSelector from '../../features/couriers/CourierSelector';
import CourierEditor from '../../features/couriers/CourierEditor';
import { useSaveCourierMutation } from '../../features/couriers/couriersApiSlice';
import { packingSecondary } from '../../utils/packing';

export default function AdminCouriersPage() {
  const [editing, setEditing] = useState(null);
  const [save, { isLoading }] = useSaveCourierMutation();
  async function toggle({ _id, name, isActive, version }) {
    if (isActive && !window.confirm('Deactivate ' + name + '? You can reactivate this courier later.')) return;
    const { error } = await save({ _id, version, isActive: !isActive });
    if (error) toast.error(error.data?.message || 'Could not confirm the change. Check the directory.');
    else toast.success(isActive ? 'Courier deactivated.' : 'Courier reactivated.');
  }
  function actions(row) {
    const whatsapp = row.whatsappNumber || row.phoneNumber;
    return <div className="flex flex-wrap items-center gap-2">
      {whatsapp && <a className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-emerald-800 hover:underline"
        href={'https://wa.me/' + whatsapp.slice(1)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
      <button type="button" className={packingSecondary} onClick={() => setEditing(row)}>Edit</button>
      <button type="button" className="min-h-11 px-2 text-sm font-medium text-slate-600 hover:underline" disabled={isLoading}
        onClick={() => toggle(row)}>{row.isActive ? 'Deactivate' : 'Reactivate'}</button>
    </div>;
  }
  return <div className="mx-auto max-w-5xl space-y-5">
    <h1 className="text-2xl font-bold tracking-tight text-slate-900">Couriers</h1>
    <CourierSelector renderActions={actions} />
    {editing && <CourierEditor courier={editing} onClose={() => setEditing(null)} onSaved={() => {
      setEditing(null);
      toast.success('Courier updated.');
    }} />}
  </div>;
}
