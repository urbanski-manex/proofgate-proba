import { loadPyodide } from './py/pyodide.mjs';

// Sprawdza, czy worker nie może wysłać niczego pod obcy adres. Domena .invalid nigdy nie istnieje.
function outsideBlocked() {
  return new Promise((resolve) => {
    self.addEventListener('securitypolicyviolation', () => resolve(true), { once: true });
    fetch('https://proofgate.invalid/').catch(() => setTimeout(() => resolve(false), 200));
  });
}

try {
  const start = performance.now();
  const blocked = await outsideBlocked();
  const boot = performance.now();
  const py = await loadPyodide({ indexURL: new URL('./py/', self.location.href).href });
  await py.loadPackage(['numpy', 'scipy', 'pandas', 'statsmodels'], { messageCallback() {} });
  const code = await (await fetch('./calc.py')).text();
  const checks = JSON.parse(py.runPython(code));
  const first = performance.now();
  py.runPython(code);
  const again = performance.now();
  self.postMessage({ checks, blocked, startMs: first - boot, againMs: again - first, totalMs: again - start });
} catch (error) {
  self.postMessage({ error: String(error) });
}
