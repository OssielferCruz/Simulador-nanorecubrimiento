import { loadPyodide } from './runtime/pyodide.mjs';

async function cargar() {
  const motor = await loadPyodide({ indexURL: new URL('./runtime/', import.meta.url).href });
  const directorio = '/home/pyodide/nanolab';
  motor.FS.mkdirTree(directorio);
  const modulos = ['__init__.py', 'api.py', 'calendario.py', 'liberacion.py', 'operacion.py'];
  await Promise.all(modulos.map(async (modulo) => {
    const respuesta = await fetch(new URL(`./python/${modulo}`, import.meta.url));
    if (!respuesta.ok) throw new Error('No se pudo descargar el modelo.');
    motor.FS.writeFile(`${directorio}/${modulo}`, await respuesta.text());
  }));
  motor.runPython('import json\nfrom nanolab import api');
  return motor;
}

const listo = cargar().catch(() => null);
self.addEventListener('message', async ({ data: { id, ruta, body } }) => {
  const motor = await listo;
  if (!motor) {
    self.postMessage({ id, status: 503, resultado: JSON.stringify({ error: 'El motor Python no se pudo cargar. Recarga la página para reintentar.' }) });
    return;
  }
  try {
    motor.globals.set('solicitud_nanoweb', body);
    const comando = ruta === '/api/config' ? 'api.configuracion()' : 'api.calcular(json.loads(solicitud_nanoweb))';
    const resultado = motor.runPython(`json.dumps(${comando}, ensure_ascii=False, allow_nan=False)`);
    self.postMessage({ id, status: 200, resultado });
  } catch (error) {
    const mensaje = String(error.message).split('\n').findLast(linea => linea.startsWith('ValueError:'));
    self.postMessage({ id, status: 422, resultado: JSON.stringify({ error: mensaje?.slice(12) ?? 'No se pudo calcular el escenario.' }) });
  } finally {
    motor.globals.delete('solicitud_nanoweb');
  }
});
