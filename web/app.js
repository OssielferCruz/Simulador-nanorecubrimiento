import { Grafica } from './grafica.js';
import { iniciarMecanismo } from './mecanismo.js';
import { solicitar } from './transporte.js';

const elemento = id => document.getElementById(id);
const todos = selector => [...document.querySelectorAll(selector)];
const nombresModo = ['meta', 'tasa', 'cobre'];
const operativos = ['carga_inicial', 'limpieza_h', 'aporte_h', 'carga_aporte'];
const fisicos = ['diametro_nm', 'cuo_pct', 'volumen_ul'];
const controlesConDeslizador = ['meta_pct', 'tasa_h', 'diametro_nm'];
const cifras = (n, decimales = 2) => n == null ? '—' : new Intl.NumberFormat('es-NI', {
  minimumFractionDigits: decimales, maximumFractionDigits: decimales,
}).format(n);
const texto = (id, valor) => { elemento(id).textContent = valor; };
const valor = id => elemento(id).valueAsNumber;
const controlColor = '#347369';
const cobreColor = '#b65a32';
const estado = { modo: 'meta', grafica: 'carga', hora: 0, revisarAntes: false, solicitud: 0 };

const grafica = new Grafica(elemento('grafica'), hora => {
  pausar();
  const evento = estado.eventos?.find(p => Math.abs(p[0] - hora) < 0.13);
  fijarHora(evento?.[0] ?? hora);
});

function actualizaControles() {
  for (const id of controlesConDeslizador) {
    const campo = elemento(id);
    const deslizador = elemento(`${id}-slider`);
    if (!campo.validity.valid) continue;
    if (campo.valueAsNumber > Number(deslizador.max)) deslizador.max = Math.ceil(campo.valueAsNumber);
    deslizador.value = campo.value;
  }
  texto('tasa-max', `${cifras(Number(elemento('tasa_h-slider').max), 0)} h⁻¹`);
  todos('[data-preset]').forEach(b => {
    const preset = estado.config?.escenarios[b.dataset.preset];
    b.setAttribute('aria-pressed', Boolean(preset && operativos.every(c => valor(c) === preset[c])));
  });
}

function indicadorCarga(cargando, mensaje = '', error = false) {
  elemento('resultados').setAttribute('aria-busy', cargando);
  elemento('estado').classList.toggle('error', error);
  texto('estado', mensaje);
  for (const id of ['csv', 'json', 'reproducir', 'siguiente-evento', 'tiempo', 'momento', 'usar-tasa']) {
    elemento(id).disabled = cargando || error || !estado.resultado;
  }
}

function programar() {
  pausar();
  actualizaControles();
  estado.solicitud += 1;
  estado.pendiente?.abort();
  clearTimeout(estado.espera);
  indicadorCarga(true, 'Calculando el escenario…');
  const turno = estado.solicitud;
  estado.espera = setTimeout(() => calcular(turno), 110);
}

async function calcular(turno) {
  const ids = [...operativos, ...(estado.modo === 'meta' ? ['meta_pct'] : estado.modo === 'tasa' ? ['tasa_h'] : fisicos)];
  const invalido = ids.find(id => !Number.isFinite(valor(id)) || !elemento(id).validity.valid);
  if (invalido) {
    const campo = elemento(invalido);
    const incremento = campo.validity.stepMismatch ? ` Usa incrementos de ${campo.step}.` : '';
    indicadorCarga(false, `Revisa ${campo.labels[0].textContent.trim()}. Rango de ${campo.min} a ${campo.max}.${incremento}`, true);
    return;
  }
  const parametros = Object.fromEntries(ids.map(id => [id, valor(id)]));
  if (estado.modo === 'cobre') parametros.efecto_tamano = elemento('efecto_tamano').checked;
  const controlador = new AbortController();
  estado.pendiente = controlador;
  try {
    const respuesta = await solicitar('/api/simular', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modo: estado.modo, parametros }), signal: controlador.signal,
    });
    const datos = await respuesta.json();
    if (!respuesta.ok) throw new Error(datos.error || 'La simulación devolvió un error.');
    if (turno !== estado.solicitud) return;
    estado.resultado = datos;
    estado.eventos = datos.serie.filas.filter(p => p[1] && p[1] !== 'antes' && p[1] !== 'inicio');
    estado.revisarAntes = false;
    mostrar();
    indicadorCarga(false);
  } catch (error) {
    if (error.name === 'AbortError' || turno !== estado.solicitud) return;
    const mensaje = error instanceof TypeError ? 'Verifica que el servidor local esté activo y vuelve a ajustar el escenario.' : error.message;
    indicadorCarga(false, mensaje, true);
  }
}

function cambiarModo(modo, recalcular = true) {
  estado.modo = modo;
  estado.grafica = 'carga';
  estado.hora = 0;
  estado.revisarAntes = false;
  for (const nombre of nombresModo) elemento(`ajuste-${nombre}`).hidden = nombre !== modo;
  todos('[data-modo]').forEach(b => {
    b.setAttribute('aria-selected', b.dataset.modo === modo);
    b.tabIndex = b.dataset.modo === modo ? 0 : -1;
  });
  elemento('vistas').setAttribute('aria-labelledby', `tab-${modo}`);
  elemento('selector-grafica').hidden = modo !== 'cobre';
  if (recalcular) programar();
}

function preajuste(nombre) {
  if (!estado.config) return;
  for (const [id, numero] of Object.entries(estado.config.escenarios[nombre])) elemento(id).value = numero;
  estado.hora = 0;
  estado.revisarAntes = false;
}

function mostrar() {
  const r = estado.resultado;
  const s = r.resumen;
  const cobre = r.modo === 'cobre';
  const esMeta = r.modo === 'meta';
  const noDisponible = ['sin_carga', 'fuera_de_rango'].includes(r.estado);
  texto('metrica-titulo', cobre ? 'Cu liberado en 24 h' : 'Tiempo para reducir 50 %');
  texto('metrica-principal', cobre ? `${cifras(s.cobre_final_ug_cm2, 5)}` : r.mitad_h == null ? '—' : `${cifras(r.mitad_h)} h`);
  texto('metrica-nota', cobre ? 'µg de Cu/cm² · masa simulada' : noDisponible ? 'Meta sin solución en este escenario' : r.tasa_h ? `${cifras(r.tasa_h, 3)} h⁻¹ · sin limpieza ni aportes` : 'Tasa adicional de 0 h⁻¹');
  texto('media-control', cifras(s.media_control));
  texto('media-recubierta', cifras(s.media_recubierto));
  elemento('reduccion').hidden = s.reduccion_pct == null || cobre;
  texto('reduccion', `${cifras(s.reduccion_pct, 1)} % menos en la media`);

  let lectura;
  if (r.estado === 'sin_carga') {
    lectura = 'La carga inicial y los aportes son cero. La reducción relativa requiere una carga positiva en el control.';
  } else if (r.estado === 'fuera_de_rango') {
    lectura = `La meta de ${cifras(r.entradas.meta_pct, 0)} % supera el rango de búsqueda. La curva muestra el resultado en el límite de ${cifras(r.tasa_aplicada_h, 0)} h⁻¹.`;
  } else if (esMeta) {
    lectura = `Para reducir la carga media un ${cifras(r.entradas.meta_pct, 0)} %, el escenario requiere una tasa adicional de ${cifras(r.tasa_h, 3)} h⁻¹. Es un requisito que podría contrastarse con mediciones de supervivencia en la formulación propuesta.`;
  } else if (cobre) {
    lectura = `Con α = ${Number(r.entradas.efecto_tamano)}, la carga media se reduce un ${cifras(s.reduccion_pct, 1)} % y el modelo libera ${cifras(s.cobre_final_ug_cm2, 5)} µg de Cu/cm². El efecto del diámetro depende del supuesto que vincula área geométrica y liberación.`;
    if (s.reduccion_pct == null) lectura = 'La carga inicial y los aportes son cero. La curva de Cu sigue representando la liberación de la película bajo los supuestos del modelo.';
  } else if (s.reduccion_pct == null) {
    lectura = 'La carga inicial y los aportes son cero. La reducción relativa requiere carga positiva en el control.';
  } else {
    lectura = `Con una tasa hipotética de ${cifras(r.tasa_h, 3)} h⁻¹, la carga media cambia de ${cifras(s.media_control)} a ${cifras(s.media_recubierto)} UFC/cm². La comparación de abajo aplica esa misma tasa al caso base.`;
  }
  texto('hallazgo-tipo', cobre ? 'Modelo exploratorio' : 'Resultado teórico');
  texto('interpretacion', lectura);
  elemento('usar-tasa').hidden = !esMeta || noDisponible;
  mostrarTabla(r);
  mostrarGrafica();
}

function tabla(encabezados, filas) {
  const t = document.createElement('table');
  const cabeza = t.createTHead().insertRow();
  for (const texto of encabezados) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = texto;
    cabeza.append(th);
  }
  const cuerpo = t.createTBody();
  for (const { celdas, activa, accion } of filas) {
    const fila = cuerpo.insertRow();
    fila.classList.toggle('actual', Boolean(activa));
    for (const celda of celdas) fila.insertCell().textContent = celda;
    if (accion) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'accion-texto';
      b.textContent = accion.etiqueta;
      b.addEventListener('click', accion.aplicar);
      fila.insertCell().append(b);
    }
  }
  elemento('comparaciones').replaceChildren(t);
}

function mostrarTabla(r) {
  if (r.modo === 'meta') {
    tabla(['Aporte cada', 'Tasa requerida (h⁻¹)', 'Tiempo para reducir 50 %', 'Escenario'], r.sensibilidad.map(f => ({
      celdas: [`${cifras(f.aporte_h, Number.isInteger(f.aporte_h) ? 0 : 2)} h`, cifras(f.tasa_h, 3), f.mitad_h == null ? '—' : `${cifras(f.mitad_h)} h`],
      activa: f.aporte_h === r.entradas.aporte_h,
      accion: { etiqueta: 'Probar', aplicar: () => { elemento('aporte_h').value = f.aporte_h; programar(); } },
    })));
  } else if (r.modo === 'cobre') {
    tabla(['Diámetro', 'Exponente α', 'Media recubierta (UFC/cm²)', 'Reducción media', 'Escenario'], r.sensibilidad.map(f => ({
      celdas: [`${f.diametro_nm} nm`, f.alfa, cifras(f.media_recubierto), f.reduccion_pct == null ? '—' : `${cifras(f.reduccion_pct)} %`],
      activa: f.diametro_nm === r.entradas.diametro_nm && f.alfa === Number(r.entradas.efecto_tamano),
      accion: { etiqueta: 'Probar', aplicar: () => {
        elemento('diametro_nm').value = f.diametro_nm;
        elemento('efecto_tamano').checked = Boolean(f.alfa);
        programar();
      } },
    })));
  } else {
    const fila = (nombre, s, activa) => ({activa, celdas: [nombre, cifras(s.media_control), cifras(s.media_recubierto), s.reduccion_pct == null ? '—' : `${cifras(s.reduccion_pct)} %`]});
    tabla(['Escenario', 'Control (UFC/cm²)', 'Recubierta (UFC/cm²)', 'Reducción media'], [
      fila('Escenario activo', r.resumen, true), fila('Caso base', r.comparacion_base, false),
    ]);
  }
}

const vistas = {
  carga: { titulo: 'Evolución de carga viable', subtitulo: 'Carga superficial a lo largo de 24 h', unidad: 'UFC/cm²',
    series: [{ leer: p => p[2], nombre: 'Sin recubrimiento', corto: 'Sin recubrir', color: controlColor },
      { leer: p => p[3], nombre: 'Con recubrimiento', corto: 'Recubierta', color: cobreColor }] },
  concentracion: { titulo: 'Concentración efectiva de Cu', subtitulo: 'La limpieza retira el Cu del volumen líquido simulado', unidad: 'mg/L',
    series: [{ leer: p => p[5], nombre: 'Cu efectivo', corto: 'Cu efectivo', color: cobreColor }] },
  liberacion: { titulo: 'Liberación acumulada de Cu', subtitulo: 'Masa acumulada por área de película', unidad: 'µg/cm²',
    series: [{ leer: p => p[4] * 1000, nombre: 'Cu acumulado', corto: 'Cu acumulado', color: cobreColor }] },
};

function mostrarGrafica() {
  const vista = vistas[estado.grafica];
  const r = estado.resultado;
  texto('grafica-titulo', vista.titulo);
  texto('grafica-subtitulo', vista.subtitulo);
  todos('[data-grafica]').forEach(b => b.setAttribute('aria-pressed', b.dataset.grafica === estado.grafica));
  const series = vista.series.map(s => ({ ...s, valores: r.serie.filas.map(p => [p[0], s.leer(p)]) }));
  const limpiezas = estado.grafica === 'liberacion' ? [] : estado.eventos.filter(p => p[1].startsWith('limpieza')).map(p => p[0]);
  const leyenda = elemento('leyenda');
  leyenda.replaceChildren();
  for (const serie of [...series, ...(limpiezas.length ? [{ nombre: 'Limpieza', limpieza: true }] : [])]) {
    const rotulo = document.createElement('span');
    const linea = document.createElement('i');
    if (serie.limpieza) rotulo.className = 'limpieza';
    else linea.style.setProperty('--color', serie.color);
    rotulo.append(linea, serie.nombre);
    leyenda.append(rotulo);
  }
  grafica.actualizar(series, limpiezas, vista.unidad);
  fijarHora(estado.hora);
}

function fijarHora(hora, conservarMomento = false) {
  if (!estado.resultado) return;
  if (!conservarMomento) estado.revisarAntes = false;
  estado.hora = Math.max(0, Math.min(24, hora));
  const puntos = estado.resultado.serie.filas;
  let siguiente = puntos.findIndex(p => p[0] > estado.hora);
  if (siguiente < 0) siguiente = puntos.length;
  const posterior = puntos[siguiente - 1];
  const simultaneo = posterior[0] === estado.hora && siguiente >= 2 && puntos[siguiente - 2][1] === 'antes' && puntos[siguiente - 2][0] === estado.hora;
  const actual = simultaneo && estado.revisarAntes ? puntos[siguiente - 2] : posterior;
  const posteriorIntermedio = puntos[siguiente];
  const f = posteriorIntermedio && actual[0] < estado.hora ? (estado.hora - actual[0]) / (posteriorIntermedio[0] - actual[0]) : 0;
  const vista = vistas[estado.grafica];
  const valores = vista.series.map(s => f ? s.leer(actual) * (1 - f) + s.leer(posteriorIntermedio) * f : s.leer(actual));
  elemento('tiempo').value = estado.hora;
  elemento('tiempo').setAttribute('aria-valuetext', `${cifras(estado.hora)} horas`);
  texto('hora', `${cifras(estado.hora)} h`);
  const nombreEvento = posterior[1].charAt(0).toUpperCase() + posterior[1].slice(1);
  texto('evento-actual', estado.hora === 0 ? 'Carga inicial' : simultaneo ? `${nombreEvento} · ${estado.revisarAntes ? 'antes' : 'después'}` : 'Entre eventos');
  elemento('momento').hidden = !simultaneo;
  texto('momento', estado.revisarAntes ? 'Ver después' : 'Ver antes');
  const lecturas = valores.map((n, i) => {
    const span = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = `${cifras(n, estado.grafica === 'liberacion' ? 5 : 2)} ${vista.unidad}`;
    span.append(`${vista.series[i].corto} `, b);
    return span;
  });
  elemento('lecturas').replaceChildren(...lecturas);
  grafica.cursor(estado.hora, valores);
}

function pausar() {
  cancelAnimationFrame(estado.animacion);
  estado.animacion = 0;
  elemento('reproducir').setAttribute('aria-label', 'Reproducir el escenario');
  elemento('reproducir').firstElementChild.textContent = '▶';
}

function reproducir() {
  if (estado.animacion) { pausar(); return; }
  if (estado.hora >= 24) fijarHora(0);
  const inicio = performance.now();
  const horaInicial = estado.hora;
  elemento('reproducir').setAttribute('aria-label', 'Pausar el escenario');
  elemento('reproducir').firstElementChild.textContent = 'Ⅱ';
  const cuadro = ahora => {
    fijarHora(horaInicial + (ahora - inicio) / 700);
    if (estado.hora >= 24) pausar();
    else estado.animacion = requestAnimationFrame(cuadro);
  };
  estado.animacion = requestAnimationFrame(cuadro);
}

function descargar(contenido, archivo, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fijarTasa(tasa) {
  elemento('tasa_h-slider').max = Math.max(4, Math.ceil(tasa));
  elemento('tasa_h').value = tasa.toFixed(3);
}

const pasos = [
  { modo: 'meta', preset: 'base', titulo: 'Establece una meta de desempeño',
    texto: 'La meta de 50 % produce una tasa requerida y un tiempo de reducción. Salta a la primera limpieza y alterna los estados antes y después para mostrar el evento común a las dos superficies.' },
  { modo: 'tasa', preset: 'contactos', titulo: 'Aplica la misma tasa con contactos más frecuentes',
    texto: 'Usamos la tasa requerida del caso base, redondeada a tres decimales. Al acortar el intervalo de aporte, compara las cargas medias absolutas y la reducción porcentual con las del caso base.' },
  { modo: 'cobre', preset: 'base', titulo: 'Comprueba el supuesto que vincula tamaño y liberación',
    texto: 'Prueba 25 nm y cambia α entre 1 y 0. Revisa la tabla y la curva de cobre acumulado. Con α = 0, los tres diámetros comparten el mismo resultado.' },
];

function cargarParametros(paso) {
  preajuste(paso?.preset ?? 'base');
  for (const id of fisicos) elemento(id).value = estado.config.cobre[id];
  elemento('efecto_tamano').checked = estado.config.cobre.efecto_tamano;
  elemento('meta_pct').value = estado.config.meta_inicial_pct;
  fijarTasa(paso?.modo === 'tasa' ? estado.tasaDemostracion : estado.config.tasa_inicial_h);
  if (paso?.modo === 'cobre') elemento('diametro_nm').value = 25;
}

function guia(paso) {
  if (!estado.config) return;
  const p = pasos[paso];
  estado.pasoGuia = p;
  elemento('guia').hidden = false;
  elemento('abrir-guia').setAttribute('aria-expanded', 'true');
  for (const b of todos('[data-paso]')) {
    if (Number(b.dataset.paso) === paso) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  }
  texto('guia-titulo', p.titulo);
  texto('guia-texto', p.texto);
  cargarParametros(p);
  cambiarModo(p.modo, false);
  if (p.modo === 'cobre') estado.grafica = 'liberacion';
  programar();
}

todos('[data-modo]').forEach(b => {
  b.addEventListener('click', () => cambiarModo(b.dataset.modo));
  b.addEventListener('keydown', evento => {
    const i = nombresModo.indexOf(b.dataset.modo);
    const destinos = { ArrowLeft: (i + 2) % 3, ArrowRight: (i + 1) % 3, Home: 0, End: 2 };
    if (!(evento.key in destinos)) return;
    evento.preventDefault();
    const modo = nombresModo[destinos[evento.key]];
    cambiarModo(modo);
    elemento(`tab-${modo}`).focus();
  });
});
todos('[data-grafica]').forEach(b => b.addEventListener('click', () => {
  if (estado.resultado?.modo !== 'cobre') return;
  estado.grafica = b.dataset.grafica;
  mostrarGrafica();
}));
todos('[data-preset]').forEach(b => b.addEventListener('click', () => { preajuste(b.dataset.preset); programar(); }));
for (const id of [...operativos, ...fisicos, 'meta_pct', 'tasa_h', 'efecto_tamano']) elemento(id).addEventListener('input', programar);
for (const id of controlesConDeslizador) {
  const deslizador = elemento(`${id}-slider`);
  deslizador.addEventListener('input', () => { elemento(id).value = deslizador.value; programar(); });
}
elemento('restaurar').addEventListener('click', () => {
  if (!estado.config) return;
  const paso = estado.pasoGuia?.modo === estado.modo ? estado.pasoGuia : undefined;
  cargarParametros(paso);
  if (paso?.modo === 'cobre') estado.grafica = 'liberacion';
  programar();
});
elemento('reproducir').addEventListener('click', reproducir);
elemento('tiempo').addEventListener('input', () => { pausar(); fijarHora(valor('tiempo')); });
elemento('siguiente-evento').addEventListener('click', () => {
  pausar();
  const siguiente = estado.eventos.find(p => p[0] > estado.hora + 1e-8) ?? estado.eventos[0];
  fijarHora(siguiente?.[0] ?? (estado.hora < 24 ? 24 : 0));
});
elemento('momento').addEventListener('click', () => {
  pausar();
  estado.revisarAntes = !estado.revisarAntes;
  fijarHora(estado.hora, true);
});
elemento('usar-tasa').addEventListener('click', () => {
  fijarTasa(estado.resultado.tasa_h);
  cambiarModo('tasa');
  elemento('tab-tasa').focus();
});
elemento('csv').addEventListener('click', () => {
  const { columnas, filas } = estado.resultado.serie;
  const csv = [columnas, ...filas].map(fila => fila.map(c => typeof c === 'string' ? '"' + c.replaceAll('"', '""') + '"' : String(c)).join(',')).join('\r\n');
  descargar('\uFEFF' + csv + '\r\n', `nanolab-${estado.resultado.modo}.csv`, 'text/csv;charset=utf-8');
});
elemento('json').addEventListener('click', () => {
  const informe = { ...estado.resultado };
  delete informe.serie;
  descargar(JSON.stringify(informe, null, 2), `nanolab-${informe.modo}.json`, 'application/json');
});
todos('[data-paso]').forEach(b => b.addEventListener('click', () => guia(Number(b.dataset.paso))));
elemento('abrir-guia').addEventListener('click', () => {
  guia(0);
  elemento('guia').scrollIntoView({ block: 'start' });
  todos('[data-paso]')[0].focus({ preventScroll: true });
});
elemento('cerrar-guia').addEventListener('click', () => {
  estado.pasoGuia = undefined;
  elemento('guia').hidden = true;
  elemento('abrir-guia').setAttribute('aria-expanded', 'false');
  elemento('abrir-guia').focus();
});

async function iniciar() {
  try {
    const respuesta = await solicitar('/api/config');
    if (!respuesta.ok) throw new Error();
    estado.config = await respuesta.json();
    estado.tasaDemostracion = estado.config.tasa_meta_base_h;
    preajuste('base');
    programar();
  } catch {
    indicadorCarga(false, 'Abre el sitio desde el servidor local de NanoLab para simular.', true);
  }
}

iniciarMecanismo();
iniciar();
