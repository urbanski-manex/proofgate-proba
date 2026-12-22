const $ = (id) => document.getElementById(id);
const KEY = 'edge-probe-runs-2';
const seconds = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const state = { runs: JSON.parse(localStorage.getItem(KEY) ?? '[]'), file: {} };

function browser() {
  const brands = navigator.userAgentData?.brands.map((b) => `${b.brand} ${b.version}`).join(', ');
  return `${brands ?? navigator.userAgent}, rdzenie: ${navigator.hardwareConcurrency}`;
}

async function online() {
  try {
    return (await fetch(`ping.txt?${Date.now()}`, { cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}

function report() {
  const lines = [
    'ProofGate, próba techniczna 2',
    `Przeglądarka: ${browser()}`,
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
  const own = new URL('sw.js', location.href).href;
  const controlled = () => navigator.serviceWorker.controller?.scriptURL === own;
  const fresh = !controlled();
  const registration = await navigator.serviceWorker.register('sw.js');
  if (fresh) {
    await new Promise((resolve, reject) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => controlled() && resolve());
      registration.installing?.addEventListener('statechange', (event) => {
        if (event.target.state === 'redundant') reject(new Error('nie udało się pobrać aplikacji'));
      });
      if (controlled()) resolve();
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
    $('status').textContent = 'Pobieranie aplikacji (ok. 52 MB przy pierwszym wejściu)…';
    const setup = await install();
    $('status').textContent = 'Uruchamianie Pythona i obliczeń…';
    const result = await calculate();
    const passed = result.checks.every((c) => c.ok);
    const summary = [
      setup.fresh ? 'pierwsze wejście' : 'kolejne wejście',
      network ? 'sieć jest' : 'BEZ SIECI',
      `pobranie ${seconds(setup.ms)}`,
      `start obliczeń ${seconds(result.startMs)} (Python ${seconds(result.bootMs)}, biblioteki ${seconds(result.packagesMs)}, obliczenia ${seconds(result.calcMs)})`,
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

async function checksum(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Plik niesie własną sumę kontrolną, więc nie trzeba pamiętać, który został pobrany.
async function sample() {
  const body = JSON.stringify({ note: 'zażółć gęślą jaźń', values: [10.1, 10.2, 9.9], id: crypto.randomUUID() });
  return `${await checksum(body)}\n${body}`;
}

async function intact(text) {
  const [sum, ...rest] = text.split('\n');
  return sum === (await checksum(rest.join('\n')));
}

async function saveDirect() {
  try {
    const handle = await window.showSaveFilePicker({ suggestedName: 'proba.proofgate' });
    const text = await sample();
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

async function download() {
  const text = await sample();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  link.download = 'proba-pobrana.proofgate';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function upload(event) {
  const [file] = event.target.files;
  if (!file) return;
  const good = await intact(await file.text());
  state.file.fallback = good ? 'działa' : `PLIK USZKODZONY LUB NIE Z TEJ PRÓBY (${file.size} B)`;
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
