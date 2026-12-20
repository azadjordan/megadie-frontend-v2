import { packingQuantity } from '../../utils/packing';

// Pick records describe the quantities confirmed at packing completion.
// Combine repeated SKU lines for display so each source is shown only once.
export default function RecordedContents({ items, pickedFrom, skuFirst = false }) {
  const hasHistory = Array.isArray(pickedFrom);
  const products = new Map();
  if (hasHistory) {
    for (const item of items) {
      const existing = products.get(item.sku);
      products.set(item.sku, existing ? { ...existing, qty: existing.qty + item.qty } : item);
    }
  }
  const displayed = hasHistory ? [...products.values()] : items;
  return <div>
    {hasHistory && pickedFrom.length === 0 && <p className="mt-2 text-sm text-slate-500">Recorded picking locations are unavailable for this order. Contact an admin if you need to check them.</p>}
    <ul className="mt-2 divide-y divide-slate-100">
      {displayed.map((item, index) => {
        const sources = hasHistory ? pickedFrom.filter(source => source.sku === item.sku) : [];
        return <li key={item.sku + index} className="py-3 text-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 break-words">
              <p className="font-medium text-slate-900">{skuFirst ? item.sku : item.name || item.sku}</p>
              {skuFirst ? item.name && <p className="mt-1 text-xs text-slate-500">{item.name}</p> : <p className="mt-1 break-all text-xs text-slate-500">{item.sku}</p>}
            </div>
            <span className="max-w-[45%] break-words text-right font-semibold tabular-nums">{packingQuantity(item.qty, item.unit)}</span>
          </div>
          {sources.length > 0 && <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-xs font-semibold text-slate-600">Picked from</p>
            <ul className="mt-1 divide-y divide-slate-200" aria-label={'Picked from ' + item.sku}>
              {sources.map(source => <li key={source.slot} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 break-words font-semibold text-slate-900">{source.slot}</span>
                <span className="max-w-[45%] break-words text-right tabular-nums text-slate-700">{packingQuantity(source.qty, item.unit)}</span>
              </li>)}
            </ul>
          </div>}
        </li>;
      })}
    </ul>
  </div>;
}
