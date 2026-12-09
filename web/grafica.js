const formato = new Intl.NumberFormat('es-NI', { maximumSignificantDigits: 3 });
const eje = '#526862';

export class Grafica {
  constructor(canvas, alMover) {
    this.canvas = canvas;
    this.contexto = canvas.getContext('2d');
    this.alMover = alMover;
    this.hora = 0;
    this.series = [];
    this.limpiezas = [];
    new ResizeObserver(() => this.dibujar()).observe(canvas);
    const inspeccionar = (evento) => {
      if (!this.area || !this.series.length) return;
      const { izq, ancho } = this.area;
      const x = evento.clientX - canvas.getBoundingClientRect().left;
      const hora = Math.min(24, Math.max(0, (x - izq) / ancho * 24));
      this.alMover(hora);
    };
    canvas.addEventListener('pointermove', (evento) => {
      if (evento.pointerType === 'mouse') inspeccionar(evento);
    });
    canvas.addEventListener('click', inspeccionar);
  }

  actualizar(series, limpiezas, unidad) {
    this.series = series;
    this.limpiezas = limpiezas;
    this.unidad = unidad;
    this.pico = Math.max(0, ...series.map(s => Math.max(...s.valores.map(p => p[1]))));
    this.dibujar();
  }

  cursor(hora, valores) {
    this.hora = hora;
    this.valores = valores;
    this.dibujar();
  }

  dibujar() {
    const canvas = this.canvas;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = this.contexto;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.series.length) return;

    const izq = w > 370 ? 51 : 44;
    const ancho = w - izq - 13;
    const arriba = 26;
    const abajo = h - 25;
    this.area = { izq, ancho };
    const orden = 10 ** Math.floor(Math.log10(Math.max(this.pico || 1, 1e-12) / 4));
    const escalon = orden * Math.ceil((this.pico || 1) / (4 * orden));
    const maximo = 4 * Math.max(escalon, orden);
    const x = t => izq + ancho * t / 24;
    const y = n => abajo - (abajo - arriba) * n / maximo;

    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.fillStyle = eje;
    ctx.textAlign = 'left';
    ctx.fillText(this.unidad, izq, 14);
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const n = maximo * i / 4;
      ctx.strokeStyle = i === 0 ? '#b9cbc2' : '#e1ebe5';
      ctx.beginPath();
      ctx.moveTo(izq, y(n));
      ctx.lineTo(x(24), y(n));
      ctx.stroke();
      ctx.fillText(formato.format(n), izq - 7, y(n));
    }
    ctx.textAlign = 'center';
    for (let t = 0; t <= 24; t += 4) ctx.fillText(`${t}`, x(t), abajo + 14);
    ctx.strokeStyle = '#9cb1a8';
    ctx.setLineDash([4, 4]);
    for (const t of this.limpiezas) {
      ctx.beginPath();
      ctx.moveTo(x(t), arriba);
      ctx.lineTo(x(t), abajo);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    this.series.forEach(({ valores, color }, i) => {
      ctx.beginPath();
      ctx.moveTo(x(valores[0][0]), y(valores[0][1]));
      for (const [hora, valor] of valores) ctx.lineTo(x(hora), y(valor));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      if (i === this.series.length - 1) {
        ctx.lineTo(x(24), abajo);
        ctx.lineTo(izq, abajo);
        ctx.closePath();
        ctx.fillStyle = `${color}14`;
        ctx.fill();
      }
    });
    const cursorX = x(this.hora);
    ctx.strokeStyle = '#314d4666';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cursorX, arriba);
    ctx.lineTo(cursorX, abajo);
    ctx.stroke();
    this.valores?.forEach((valor, i) => {
      if (!this.series[i]) return;
      ctx.beginPath();
      ctx.arc(cursorX, y(valor), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = this.series[i].color;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }
}
