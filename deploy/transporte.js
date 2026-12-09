let motor;
let secuencia = 0;
const pendientes = new Map();

function conectar() {
  const worker = new Worker(new URL('./motor-worker.js', import.meta.url), { type: 'module' });
  worker.addEventListener('message', ({ data }) => {
    pendientes.get(data.id)?.resolver(data);
  });
  worker.addEventListener('error', () => {
    for (const { rechazar } of pendientes.values()) rechazar(new Error('El motor Python no se pudo iniciar. Recarga la página para reintentar.'));
    worker.terminate();
    motor = undefined;
  });
  return worker;
}

export function solicitar(ruta, { body, signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const id = ++secuencia;
    const limpiar = () => { pendientes.delete(id); signal?.removeEventListener('abort', cancelar); };
    const cancelar = () => { limpiar(); reject(signal.reason); };
    pendientes.set(id, {
      resolver: ({ status, resultado }) => { limpiar(); resolve(new Response(resultado, { status })); },
      rechazar: error => { limpiar(); reject(error); },
    });
    signal?.addEventListener('abort', cancelar, { once: true });
    motor ??= conectar();
    motor.postMessage({ id, ruta, body: body ?? '' });
  });
}
