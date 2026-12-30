import { useEffect, useRef, useState } from 'react';
import { FiCamera, FiImage, FiMaximize2 } from 'react-icons/fi';
import { packingSecondary, workerPrimary } from '../../utils/packing';

const sections = {
  products: ['Products and quantities', 'Show all the items before sealing the carton.'],
  carton: ['Packed & Labelled Carton', 'Show the closed carton with the written details clearly visible.'],
  pickup_location: ['Pickup location', 'Show where to find the carton. You can circle it in your phone gallery first.'],
  delivery: ['Delivery photo', 'Show the parcels at handoff or a signed delivery slip. Keep faces and contact details out of view.'],
};

function Preview({ photo, number, onReplace, onRemove }) {
  const [expanded, setExpanded] = useState(false);
  const image = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo.file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo.file]);
  const replaceLabel = photo.fromGallery ? 'Replace' : 'Retake';
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" aria-expanded={expanded} aria-label={(expanded ? 'Minimize' : 'View') + ' selected photo ' + number}
      onClick={() => setExpanded(!expanded)} className={'relative overflow-hidden rounded-lg bg-slate-50 ' + (expanded ? 'basis-full' : 'h-14 w-16')}>
      <img ref={image} alt={'Selected photo ' + number} className={expanded ? 'mx-auto max-h-[55dvh] max-w-full object-contain' : 'h-full w-full object-cover'} />
      {!expanded && <FiMaximize2 aria-hidden="true" className="absolute right-1 bottom-1 rounded bg-white p-0.5 text-slate-700" />}
    </button>
    <button type="button" onClick={onReplace} className={packingSecondary} aria-label={replaceLabel + ' photo ' + number}>{replaceLabel}</button>
    <button type="button" onClick={onRemove} className={packingSecondary} aria-label={'Remove photo ' + number}>Remove</button>
  </div>;
}

export default function ProofPhotos({ category, photos, onChange, disabled, invalid, reason, onReason, canAdd = true }) {
  const [title, hint] = sections[category];
  const camera = useRef(null);
  const gallery = useRef(null);
  const replacement = useRef(null);
  const [error, setError] = useState('');
  const pickup = category === 'pickup_location';
  const selected = photos.filter(photo => photo.category === category);
  const unavailable = reason !== undefined;

  function choose(input, previous = null) {
    replacement.current = previous;
    input.current.click();
  }
  function add(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    const previous = replacement.current;
    if (!file || disabled || (!previous && !canAdd)) return;
    if (file.size > 12 * 1024 * 1024) {
      setError('That photo is larger than 12 MB. Try a smaller photo.');
      return;
    }
    const next = { category, id: crypto.randomUUID(), file, fromGallery: input === gallery.current };
    setError('');
    onChange(previous ? photos.map(photo => photo === previous ? next : photo) : [...photos, next]);
  }

  return <fieldset disabled={disabled} className={'min-w-0 space-y-2 rounded-xl border px-3 pb-2 ' + (invalid ? 'border-rose-500' : 'border-slate-200')}>
    <legend className="px-1 font-semibold">{title}{pickup && onReason && ' (optional)'}</legend>
    <p className="text-sm text-slate-600">{hint}</p>
    {!unavailable && <>
      {selected.map(photo => <Preview key={photo.id} photo={photo} number={photos.indexOf(photo) + 1}
        onReplace={() => choose(photo.fromGallery ? gallery : camera, photo)}
        onRemove={() => { setError(''); onChange(photos.filter(item => item !== photo)); }} />)}
      {canAdd && (!pickup || !selected.length) && <div className="flex flex-wrap gap-2">
        <button type="button" className={(selected.length || pickup ? packingSecondary : workerPrimary) + ' grow'} onClick={() => choose(camera)}>
          <FiCamera aria-hidden="true" />Take photo
        </button>
        <button type="button" className={packingSecondary + ' grow'} onClick={() => choose(gallery)}>
          <FiImage aria-hidden="true" />Choose from gallery
        </button>
      </div>}
      {!canAdd && !selected.length && <p className="text-sm text-amber-900">Remove an extra photo to add this one.</p>}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={add} />
      <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={add} />
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    </>}
    {!pickup && !selected.length && <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="h-5 w-5" checked={unavailable} onChange={event => onReason(event.target.checked ? '' : undefined)} />
      Unable to provide a photo
    </label>}
    {unavailable && <label className="block text-sm font-medium">Why couldn’t you provide a photo? (required)
      <textarea autoFocus rows={2} maxLength={500} value={reason} aria-required="true" placeholder="Enter a short reason"
        onChange={event => onReason(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
    </label>}
  </fieldset>;
}
