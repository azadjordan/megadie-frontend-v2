export function storageProfile(storage, category, form) {
  if (form.productType !== "Ribbon" || !storage?.materials?.includes(category?.key) ||
      form.packingUnit !== storage.packingUnit) return null;
  return storage.profiles[form.size] ?? null;
}
