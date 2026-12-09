'use strict';

const api = '/api/offline-activities';
const pairingKey = 'farmos-offline-scope';
const draftPrefix = 'farmos-offline-draft:';
const pairedCookie = 'farmos-offline-paired';
let hindi = false;
try { hindi = localStorage.getItem('farmos-language') === 'hi'; }
catch { /* Storage access is checked again when saving a draft. */ }
const translations = {
  back: 'खेत का काम', heading: 'बिना इंटरनेट काम दर्ज करें',
  intro: 'काम इस फ़ोन में सहेजें। इंटरनेट लौटने पर FarmOS में भेजें।',
  device: 'साइन इन करके अपने भरोसेमंद फ़ोन पर ऑफ़लाइन एंट्री चालू करें।',
  prepare: 'इस फ़ोन पर ऑफ़लाइन एंट्री चालू करें', signIn: 'साइन इन करें',
  title: 'काम का नाम', type: 'काम का प्रकार', date: 'काम की तारीख',
  save: 'काम सहेजें', queue: 'इस फ़ोन में सहेजे गए काम', empty: 'भेजने के लिए कोई काम नहीं है।',
  sync: 'अभी सिंक करें', cultivation: 'जुताई', sowing: 'बुवाई', spraying: 'छिड़काव',
  irrigation: 'सिंचाई', harvesting: 'कटाई', fertilizing: 'खाद देना', weeding: 'निराई',
  repair: 'मरम्मत', diesel_refill: 'डीज़ल भराई', transport: 'ढुलाई', other: 'अन्य',
};
if (hindi) {
  document.documentElement.lang = 'hi';
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = translations[node.dataset.t] ?? node.textContent;
}

const element = id => document.getElementById(id);
let syncing = false;
let scope = null;

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function storedDrafts() {
  try {
    return Object.keys(localStorage).filter(key => key.startsWith(draftPrefix))
      .map(key => read(key, null)).filter(Boolean);
  } catch {
    return [];
  }
}

function draftMatches(draft, current) {
  return current && draft.userId === current.userId
    && draft.organizationId === current.organizationId && draft.farmId === current.farmId;
}

function render() {
  element('connection').textContent = navigator.onLine ? (hindi ? 'ऑनलाइन' : 'Online') : (hindi ? 'ऑफ़लाइन' : 'Offline');
  element('prepare').disabled = !navigator.onLine || !('serviceWorker' in navigator);
  element('setup').hidden = Boolean(scope);
  element('entry').hidden = !scope;
  element('queue').hidden = !scope;
  const drafts = storedDrafts().filter(draft => draftMatches(draft, scope));
  element('empty').hidden = drafts.length > 0;
  element('sync').disabled = syncing || !navigator.onLine || !drafts.some(draft => !draft.rejected);
  element('queue-items').replaceChildren(...drafts.map(draft => {
    const row = document.createElement('li');
    const discard = document.createElement('button');
    discard.type = 'button';
    discard.textContent = hindi ? 'हटाएँ' : 'Discard';
    discard.disabled = syncing;
    discard.addEventListener('click', () => {
      if (!window.confirm('Discard this saved activity?')) return;
      localStorage.removeItem(draftPrefix + draft.id);
      render();
    });
    row.append(document.createTextNode(draft.title + ' · ' + draft.date + (draft.rejected ? ' · rejected' : ' · waiting')), discard);
    return row;
  }));
}

async function fetchScope() {
  const response = await fetch(api, { cache: 'no-store' });
  if (response.status === 403) {
    element('sign-in').hidden = false;
    return null;
  }
  if (!response.ok) return null;
  return response.json();
}

async function sync() {
  if (syncing || !scope || !navigator.onLine) return;
  const drafts = storedDrafts().filter(draft => draftMatches(draft, scope) && !draft.rejected);
  if (!drafts.length) return;
  syncing = true;
  render();
  let saved = 0;
  try {
    const current = await fetchScope();
    if (!draftMatches(scope, current)) {
      element('feedback').textContent = 'Return to the account and workspace used to save this work before syncing.';
      return;
    }
    for (const draft of drafts) {
      const response = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (response.ok) {
        localStorage.removeItem(draftPrefix + draft.id);
        saved++;
      } else if (response.status === 422 || response.status === 400) {
        write(draftPrefix + draft.id, { ...draft, rejected: true });
      } else {
        element('feedback').textContent = 'Sync paused. Your drafts are still saved on this device.';
        return;
      }
    }
    element('feedback').textContent = saved + ' activities synced. Rejected drafts remain on this device.';
  } catch {
    element('feedback').textContent = 'Connection interrupted. Remaining drafts are still saved.';
  } finally {
    syncing = false;
    render();
  }
}

element('prepare').addEventListener('click', async () => {
  try {
    const current = await fetchScope();
    if (!current) {
      element('feedback').textContent = 'Sign in to an authorized FarmOS workspace to enable offline entry.';
      return;
    }
    await navigator.serviceWorker.register('/offline-worker.js');
    await navigator.serviceWorker.ready;
    write(pairingKey, current);
    document.cookie = pairedCookie + '=' + current.userId + '; Path=/; SameSite=Lax; Max-Age=2592000'
      + (location.protocol === 'https:' ? '; Secure' : '');
    scope = current;
    render();
    await sync();
  } catch {
    element('feedback').textContent = 'Offline entry could not be prepared. Check your connection and browser settings.';
  }
});

element('entry').addEventListener('submit', event => {
  event.preventDefault();
  const title = element('title').value.trim();
  if (!scope || !title) return;
  try {
    const drafts = storedDrafts();
    if (drafts.length >= 250) throw new Error('queue full');
    const id = crypto.randomUUID();
    write(draftPrefix + id, { ...scope, id, title, activityType: element('type').value, date: element('date').value });
    element('title').value = '';
    element('feedback').textContent = 'Activity saved on this device.';
    render();
    void sync();
  } catch {
    element('feedback').textContent = 'The activity could not be saved. Sync or discard old drafts and try again.';
  }
});

element('sync').addEventListener('click', sync);
window.addEventListener('online', () => { render(); void sync(); });
window.addEventListener('offline', render);
window.addEventListener('storage', event => {
  if (event.key?.startsWith(draftPrefix)) render();
});
window.addEventListener('focus', () => {
  if (scope && !document.cookie.split('; ').includes(pairedCookie + '=' + scope.userId)) scope = null;
  render();
});
element('date').value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', dateStyle: 'short' }).format(new Date());

async function start() {
  const saved = read(pairingKey, null);
  const matchedCookie = saved && document.cookie.split('; ').includes(pairedCookie + '=' + saved.userId);
  if (matchedCookie) {
    if (!navigator.onLine) scope = saved;
    else {
      try {
        const current = await fetchScope();
        if (draftMatches(saved, current)) {
          scope = current;
          write(pairingKey, current);
        }
      } catch { scope = saved; }
    }
  }
  render();
  void sync();
}
void start();
