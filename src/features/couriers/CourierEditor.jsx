import { useState } from 'react';
import PackingDialog from '../../components/packing/PackingDialog';
import { packingPrimary, packingSecondary } from '../../utils/packing';
import { useSaveCourierMutation } from './couriersApiSlice';

const fields = [
  ['name', 'Courier name'],
  ['contactName', 'Contact person'],
  ['phoneNumber', 'Phone', 'tel'],
  ['whatsappNumber', 'WhatsApp', 'tel'],
  ['notes', 'Internal notes'],
];

export default function CourierEditor({ courier, onClose, onSaved }) {
  const [save, { isLoading, error }] = useSaveCourierMutation();
  const [dirty, setDirty] = useState(false);
  const close = () => {
    if (!dirty || window.confirm('Discard unsaved courier changes?')) onClose();
  };
  async function submit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (isLoading) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (courier) Object.assign(values, { _id: courier._id, version: courier.version });
    const result = await save(values);
    if (result.data) onSaved(result.data);
  }

  return <PackingDialog title={courier ? 'Edit courier' : 'Add courier'} busy={isLoading} onClose={close}>
    <form onSubmit={submit} onChange={() => setDirty(true)} className="space-y-4">
      <fieldset disabled={isLoading} className="space-y-3">
        {fields.map(([key, label, type]) => {
          const props = { name: key, defaultValue: courier?.[key] || '',
            className: 'mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-normal' };
          return <label key={key} className="block text-sm font-medium text-slate-800">
            {label}{key === 'name' && ' *'}
            {key === 'notes' ? <textarea {...props} rows={3} maxLength={2000} /> :
              <input {...props} type={type || 'text'} maxLength={type ? 30 : 120} required={key === 'name'}
                placeholder={key === 'whatsappNumber' ? 'Defaults to phone' : key === 'phoneNumber' ? '050 123 4567 or +971…' : ''} />}
          </label>;
        })}
      </fieldset>
      {error && <p role="alert" className="text-sm text-rose-700">{error.data?.message || 'Could not confirm the save. Check the directory before retrying.'}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={packingSecondary} disabled={isLoading} onClick={close}>Cancel</button>
        <button className={packingPrimary} disabled={isLoading}>{isLoading ? 'Saving…' : 'Save courier'}</button>
      </div>
    </form>
  </PackingDialog>;
}
