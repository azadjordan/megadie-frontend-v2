export const moveError = error => error?.data?.message || 'Could not connect. Check your connection and try again.';
export const newMoveRequest = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');

export const shortSlot = label => label.replace(/-AE1$/, '');

export function moveStatus(job) {
  if (job.state === 'active' && job.phase) return {
    checking: 'Checking slots', ready: 'Ready to move', moving: 'Moving stock', verify: job.staged && !job.partial ? 'Saved' : 'Final check',
  }[job.phase];
  if (job.phase && job.state === 'closed') return ({
    checked_only: 'Checks saved · Move no longer suitable', grouped: 'Stock grouped', partial: 'Partial placement',
    restored: 'Placement reversed', follow_up: 'Check paused · Follow-up needed', no_stock_moved: 'No stock moved',
  })[job.closedReason] || 'Move closed';
  if (job.state === 'freed') return 'Slot freed';
  if (job.state === 'closed') return job.closedReason === 'slot_still_occupied' ? 'Slot still occupied' : 'Move closed';
  if (job.state === 'issue') return 'Needs attention';
  if (job.state === 'paused') return 'Paused';
  return job.steps.length ? 'In progress' : 'Awaiting shelf check';
}
