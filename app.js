const $ = (id) => document.getElementById(id);
const KEY = 'edge-probe-runs';
const seconds = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const state = { runs: JSON.parse(localStorage.getItem(KEY) ?? '[]'), file: {} };

async function online() {
  try {
    return (await fetch(`ping.txt?${Date.now()}`, { cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}

function report() {
  const lines = [
    'ProofGate, próba techniczna',
    `Przeglądarka: ${navigator.userAgent}`,
    `Bezpieczny kontekst: ${window.isSecureContext ? 'tak' : 'NIE'}`,
    `Service worker: ${'serviceWorker' in navigator ? 'tak' : 'NIE'}`,
    `Zapis wprost do pliku: ${'showSaveFilePicker' in window ? 'dostępny' : 'NIEDOSTĘPNY'}`,
    ...state.runs.map((run, i) => `Uruchomienie ${i + 1}: ${run}`),
    `Zapis i odczyt wprost: ${state.file.direct ?? 'nie sprawdzono'}`,
    `Pobierz i wczytaj: ${state.file.fallback ?? 'nie sprawdzono'}`,
  ];
  $('report').value = lines.join('\n');
}

function addRun(text) {
  state.runs.push(text);
  localStorage.setItem(KEY, JSON.stringify(state.runs));
  report();
}

async function install() {
  const start = performance.now();
  const fresh = !navigator.serviceWorker.controller;
  const registration = await navigator.serviceWorker.register('sw.js');
  if (fresh) {
    await new Promise((resolve, reject) => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
      registration.installing?.addEventListener('statechange', (event) => {
        if (event.target.state === 'redundant') reject(new Error('nie udało się pobrać aplikacji'));
      });
      if (navigator.serviceWorker.controller) resolve();
    });
  }
  return { fresh, ms: performance.now() - start };
}

function calculate() {
  return new Promise((resolve, reject) => {
    const worker = new Worker('worker.js', { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = (event) => reject(new Error(event.message || 'worker nie wystartował'));
  });
}

async function run() {
  const network = await online();
  try {
    $('status').textContent = 'Pobieranie aplikacji (ok. 45 MB przy pierwszym wejściu)…';
    const setup = await install();
    $('status').textContent = 'Uruchamianie Pythona i obliczeń…';
    const result = await calculate();
    const passed = result.checks.every((c) => c.ok);
    const summary = [
      setup.fresh ? 'pierwsze wejście' : 'kolejne wejście',
      network ? 'sieć jest' : 'BEZ SIECI',
      `pobranie ${seconds(setup.ms)}`,
      `start obliczeń ${seconds(result.startMs)}`,
      `powtórka ${seconds(result.againMs)}`,
      passed ? 'wyniki zgodne ze wzorcem' : 'WYNIKI NIEZGODNE',
      result.blocked ? 'wysyłanie na zewnątrz zablokowane' : 'WYSYŁANIE NA ZEWNĄTRZ NIEZABLOKOWANE',
    ].join(', ');
    $('status').textContent = `${passed ? 'Gotowe' : 'Błąd'}: ${summary}.`;
    addRun(summary);
  } catch (error) {
    $('status').textContent = `Błąd: ${error.message}`;
    addRun(`${network ? 'sieć jest' : 'BEZ SIECI'}, BŁĄD: ${error.message}`);
  }
}

const sample = () => JSON.stringify({ format: 1, note: 'zażółć gęślą jaźń', values: [10.1, 10.2, 9.9], id: crypto.randomUUID() });

async function saveDirect() {
  try {
    const handle = await window.showSaveFilePicker({ suggestedName: 'proba.proofgate' });
    const text = sample();
    const stream = await handle.createWritable();
    await stream.write(text);
    await stream.close();
    const back = await (await handle.getFile()).text();
    state.file.direct = back === text ? 'działa' : 'ODCZYT RÓŻNI SIĘ OD ZAPISU';
  } catch (error) {
    state.file.direct = error.name === 'AbortError' ? 'anulowano' : `NIE DZIAŁA (${error.name}: ${error.message})`;
  }
  $('direct-result').textContent = state.file.direct;
  report();
}

function download() {
  const text = sample();
  localStorage.setItem('edge-probe-sample', text);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  link.download = 'proba-pobrana.proofgate';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function upload(event) {
  const [file] = event.target.files;
  if (!file) return;
  const same = (await file.text()) === localStorage.getItem('edge-probe-sample');
  state.file.fallback = same ? 'działa' : 'WCZYTANY PLIK JEST INNY NIŻ POBRANY';
  $('fallback-result').textContent = state.file.fallback;
  report();
}

$('direct').addEventListener('click', saveDirect);
$('direct').disabled = !('showSaveFilePicker' in window);
$('download').addEventListener('click', download);
$('upload').addEventListener('change', upload);
$('copy').addEventListener('click', async () => {
  $('report').select();
  await navigator.clipboard.writeText($('report').value);
  $('copy').textContent = 'Skopiowano';
});

report();
if ('serviceWorker' in navigator) run();
else $('status').textContent = 'Ta przeglądarka albo ten adres nie pozwala na pracę offline (brak service workera).';
