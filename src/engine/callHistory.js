/**
 * VoxGuard — Session Call Log & Blocked Numbers Persistence
 */

const BLOCKLIST_KEY = 'voxguard_blocked_numbers_v1';
const LOG_KEY = 'voxguard_call_log_v1';

export function loadBlockedNumbers() {
  try {
    const raw = localStorage.getItem(BLOCKLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBlockedNumber(entry) {
  const current = loadBlockedNumbers();
  const next = [
    entry,
    ...current.filter((item) => item.number !== entry.number),
  ].slice(0, 50);
  try {
    localStorage.setItem(BLOCKLIST_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function removeBlockedNumber(number) {
  const next = loadBlockedNumbers().filter((item) => item.number !== number);
  try {
    localStorage.setItem(BLOCKLIST_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function loadCallLog() {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendCallLog(entry) {
  const current = loadCallLog();
  const next = [entry, ...current].slice(0, 25);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}
