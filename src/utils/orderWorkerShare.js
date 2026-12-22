const line = (value) => String(value || "").replace(/[\r\n]+/g, " ").trim();
const units = (qty) => `${qty} ${qty === 1 ? "unit" : "units"}`;
const slotSort = new Intl.Collator("en", { numeric: true });

export function getWorkerProblems(sheet) {
  const problems = [...(sheet.preparationProblems ?? sheet.problems ?? [])];
  if (!line(sheet.assignedTo)) problems.push("Assigned To is required.");
  if (!["prepare_only", "prepare_deliver"].includes(sheet.preparationMode)) problems.push("Choose Prepare Only or Prepare & Deliver.");
  if (sheet.preparationMode === "prepare_deliver") {
    if (sheet.delivery?.savedToOrder === false) problems.push("Review and save the delivery details for this order.");
    if (!line(sheet.delivery?.details?.address) && !line(sheet.delivery?.details?.googleMapsUrl)) problems.push("Delivery location is missing: add an address or map.");
  }
  return [...new Set(problems)];
}

// This receives the purpose-built sheet, never a raw order/User/courier message.
export function buildWorkerOrderShareText(sheet) {
  if (["Cancelled", "Delivered"].includes(sheet?.status)) {
    throw new Error("Closed orders cannot be prepared or dispatched.");
  }
  const items = new Map();
  for (const item of sheet.items || []) {
    const sku = line(item.sku);
    const group = items.get(sku) || { orderedQty: 0, slots: new Map() };
    group.orderedQty += item.orderedQty;
    items.set(sku, group);
  }
  for (const pick of sheet.picks || []) {
    const group = items.get(line(pick.sku));
    if (!group) continue;
    const slot = line(pick.slot);
    const allocation = group.slots.get(slot) || { qty: 0, deductedQty: 0 };
    allocation.qty += pick.qty;
    if (pick.deducted) allocation.deductedQty += pick.qty;
    group.slots.set(slot, allocation);
  }
  const total = [...items.values()].reduce((sum, item) => sum + item.orderedQty, 0);
  const summary = `${items.size} ${items.size === 1 ? "item" : "items"} — ${units(total)}`;
  const numberedItems = [...items].map(([sku, item], index) => ({
    ...item, sku, number: String(index + 1).padStart(2, "0"),
  }));
  const assignedTo = line(sheet.assignedTo);
  const problems = getWorkerProblems(sheet);
  const draft = problems.length > 0;
  const task = sheet.preparationMode === "prepare_only" ? "PREPARE ONLY" : sheet.preparationMode === "prepare_deliver" ? "PREPARE & DELIVER" : "CHOOSE TASK";
  const lines = [
    `*${draft ? "PREPARATION DRAFT — HOLD" : task}*`,
    ...(draft ? [`_Task:_ ${task}`] : []),
    `_Client:_ *${line(sheet.customerName) || "Unknown client"}*`,
    `_Order:_ ${line(sheet.orderNumber)}`,
    `_Carton Tag:_ *${line(sheet.label)}*`,
  ];
  lines.push(`_Assigned To:_ *${assignedTo || "Required"}*`);
  if (sheet.handoff) lines.push(line(sheet.handoff), "Confirm with the admin before releasing the carton.");
  lines.push(`*${summary}*`);
  if (draft) lines.push("", ...problems.map((problem) => `⚠ ${line(problem)}`));
  if (sheet.notices?.length) lines.push("", ...sheet.notices.map((notice) => `⚠ ${line(notice)}`));
  lines.push("", "*1. PICK*");
  for (const item of numberedItems) {
    lines.push(`*${item.number})* ${item.sku}`);
    for (const [slot, allocation] of [...item.slots].sort(([a], [b]) => slotSort.compare(a, b))) {
      const deducted = allocation.deductedQty ? ` (${allocation.deductedQty} deducted)` : "";
      lines.push(`   ↳ ${slot}: *${units(allocation.qty)}*${deducted}`);
    }
    if (!item.slots.size) lines.push("   ↳ No reserved slots — confirm before picking.");
  }
  lines.push("", "*2. PACK & CHECK*");
  for (const item of numberedItems) {
    lines.push(`☐ *${item.number})* ${item.sku} — *${item.orderedQty}*`);
  }
  lines.push(`*Total: ${summary}*`);
  if (sheet.preparationMode === "prepare_deliver") {
    lines.push("", "*3. DELIVER*");
    const delivery = sheet.delivery?.details || {};
    if (delivery.address) lines.push(`_Address:_ ${line(delivery.address)}`);
    if (delivery.googleMapsUrl) lines.push(`_Map:_ ${line(delivery.googleMapsUrl)}`);
  }
  return lines.join("\n");
}
