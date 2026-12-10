const ANCHO = 920;
const ALTO = 330;
const SUPERFICIE = 234;
const DURACION_MS = 9800;
const fases = [
  { instante: 0, texto: 'Las bacterias llegan al líquido sobre la superficie recubierta.' },
  { instante: 0.49, texto: 'La película de poliuretano contiene nanopartículas de CuO. El modelo supone que el cobre liberado se distribuye en el líquido superficial.' },
  { instante: 1, texto: 'El modelo vincula el cobre efectivo con la pérdida de viabilidad. Las bacterias en gris representan la carga que se inactiva.' },
];

const bacterias = [
  [111, 138, -0.37], [198, 187, 0.39], [276, 116, 1.18], [368, 170, -0.32],
  [476, 102, 0.36], [550, 187, -0.79], [655, 141, -0.35], [730, 190, 0.32], [815, 111, 0.86],
];

const limitar = n => Math.min(1, Math.max(0, n));
const suave = n => limitar(n) ** 2 * (3 - 2 * limitar(n));
const fraccion = n => n - Math.floor(n);

function gradiente(ctx, y1, y2, colores) {
  const grad = ctx.createLinearGradient(0, y1, 0, y2);
  for (const [punto, color] of colores) grad.addColorStop(punto, color);
  return grad;
}

function circulo(ctx, x, y, radio, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.fill();
}

function dibujarBacteria(ctx, x, y, giro, inactiva) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  ctx.scale(1 - 0.16 * inactiva, 1 - 0.2 * inactiva);
  ctx.fillStyle = gradiente(ctx, -15, 15, [[0, '#9bf6ce'], [0.36, '#48c698'], [1, '#1a715f']]);
  ctx.beginPath();
  ctx.roundRect(-30, -14, 60, 28, 14);
  ctx.fill();
  ctx.strokeStyle = '#baf5df';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.globalAlpha = inactiva;
  ctx.fillStyle = '#5d7778';
  ctx.fill();
  ctx.strokeStyle = '#94aeac';
  ctx.stroke();
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 5; i++) circulo(ctx, i * 8 - 16, i % 2 ? 3 : -3, 1.7, '#e0fff3');
  ctx.restore();
}

function dibujarEscena(ctx, progreso) {
  ctx.fillStyle = gradiente(ctx, 0, ALTO, [[0, '#091c20'], [0.67, '#19393d'], [1, '#0d272a']]);
  ctx.fillRect(0, 0, ANCHO, ALTO);
  const halo = ctx.createRadialGradient(460, 180, 14, 460, 180, 420);
  halo.addColorStop(0, '#519a8b44');
  halo.addColorStop(1, '#519a8b00');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, ANCHO, SUPERFICIE);
  for (let i = 0; i < 89; i++) {
    const x = (i * 173) % ANCHO;
    const y = (i * 83) % (SUPERFICIE - 12);
    circulo(ctx, x, y, i % 7 === 0 ? 1.6 : 0.8, i % 2 ? '#a5d2c72b' : '#a5d2c716');
  }

  ctx.fillStyle = gradiente(ctx, SUPERFICIE, 271, [[0, '#679679'], [0.22, '#3a6256'], [1, '#173633']]);
  ctx.fillRect(0, SUPERFICIE, ANCHO, 37);
  ctx.fillStyle = gradiente(ctx, 271, ALTO, [[0, '#cbdbd8'], [0.15, '#758d8b'], [0.48, '#9eb4b1'], [1, '#314b51']]);
  ctx.fillRect(0, 271, ANCHO, ALTO - 271);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#20313629' : '#c4d3d12a';
    ctx.fillRect((i * 91) % 320, 273 + i * 2.1, ANCHO, 0.65);
  }
  ctx.fillStyle = '#c1ebbc';
  ctx.fillRect(0, SUPERFICIE, ANCHO, 1.4);
  ctx.fillStyle = '#b6cdcb';
  ctx.fillRect(0, 271, ANCHO, 1);
  for (let i = 0; i < 59; i++) {
    const x = (i * 181 + 12) % ANCHO;
    const y = SUPERFICIE + 6 + (i * 47) % 24;
    circulo(ctx, x, y, 1 + (i % 4) * 0.42, i % 3 ? '#db8a55b3' : '#ffb777');
  }

  for (let i = 0; i < 55; i++) {
    const subida = suave((progreso - 0.18 - (i % 15) * 0.022) * 1.84);
    const x = fraccion(Math.sin(i * 47.13 + 8) * 43758.55) * ANCHO + Math.sin(i + progreso * 8) * 19 * subida;
    const y = SUPERFICIE - subida * (42 + fraccion(Math.sin(i * 19.77 + 2) * 29063.11) * 136);
    ctx.globalAlpha = subida * (0.48 + (i % 5) * 0.11);
    circulo(ctx, x, y, 3.4 + i % 3, '#eea16823');
    circulo(ctx, x, y, 1.45 + (i % 4) * 0.52, '#ffba7f');
  }
  ctx.globalAlpha = 1;
  bacterias.forEach(([x, y, giro], i) => {
    const inactiva = i % 4 === 2 ? 0 : suave((progreso - 0.55 - (i % 3) * 0.065) * 5);
    const deriva = Math.sin(i * 3 + progreso * 7);
    dibujarBacteria(ctx, x + deriva * 8 * progreso, y + deriva * 5 * progreso + inactiva * 16, giro + deriva * 0.08, inactiva);
  });
}

export function iniciarMecanismo() {
  const canvas = document.getElementById('vista-mecanismo');
  const ctx = canvas.getContext('2d');
  const boton = document.getElementById('animar-mecanismo');
  const descripcion = document.getElementById('descripcion-mecanismo');
  const botones = [...document.querySelectorAll('[data-fase]')];
  const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
  let progreso = 0;
  let fase = -1;
  let cuadro = 0;

  function dibujar() {
    if (!ctx) return;
    const escala = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(canvas.clientWidth * escala));
    const h = Math.max(1, Math.round(canvas.clientHeight * escala));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / ANCHO, 0, 0, h / ALTO, 0, 0);
    dibujarEscena(ctx, progreso);
  }

  function mostrar(avance, i = avance < 0.24 ? 0 : avance < 0.65 ? 1 : 2) {
    progreso = avance;
    canvas.parentElement.style.setProperty('--avance', `${100 * progreso}%`);
    if (fase !== i) {
      fase = i;
      descripcion.textContent = fases[i].texto;
      botones.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    }
    dibujar();
  }

  function detener() {
    cancelAnimationFrame(cuadro);
    cuadro = 0;
    boton.textContent = reducirMovimiento.matches ? 'Siguiente etapa' : progreso === 1 ? 'Repetir' : progreso ? 'Continuar' : 'Reproducir';
  }

  function elegir(i) {
    mostrar(fases[i].instante, i);
    detener();
  }

  boton.addEventListener('click', () => {
    if (reducirMovimiento.matches) { elegir((fase + 1) % fases.length); return; }
    if (cuadro) { detener(); return; }
    const desde = progreso === 1 ? 0 : progreso;
    const inicio = performance.now();
    boton.textContent = 'Pausar';
    const animar = ahora => {
      mostrar(limitar(desde + (ahora - inicio) / DURACION_MS));
      if (progreso === 1) detener();
      else cuadro = requestAnimationFrame(animar);
    };
    cuadro = requestAnimationFrame(animar);
  });
  botones.forEach((b, i) => b.addEventListener('click', () => elegir(i)));
  reducirMovimiento.addEventListener('change', detener);
  new ResizeObserver(dibujar).observe(canvas);
  elegir(0);
}
