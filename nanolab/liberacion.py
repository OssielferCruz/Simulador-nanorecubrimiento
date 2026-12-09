"""Modelo de escenarios de la sección 5.3, con tiempo en horas y Cu en mg."""

from dataclasses import dataclass, replace
from math import ceil, exp, isfinite, log, log10, sqrt

from .calendario import HORIZONTE_H, aplicar, etiqueta, tramos

AREA_CM2 = 6.45
ESPESOR_UM = 50
DENSIDAD_G_CM3 = 1.2
FRACCION_CU = 63.546 / 79.545
# Anclajes exploratorios de la Tabla 8. C(2 h) = 2 mg/L y 3 log a 2 h.
KH_REFERENCIA = 2 * 20e-6 / (AREA_CM2 * sqrt(2))
KCW_REFERENCIA = 3 * log(10) / (8 / 3)


@dataclass(frozen=True)
class Escenario:
    diametro_nm: float = 50
    cuo_pct: float = 10
    volumen_ul: float = 20
    actividad_relativa: float = 1
    carga_inicial: float = 100
    limpieza_h: float = 8
    aporte_h: float = 2
    carga_aporte: float = 50
    efecto_tamano: bool = True


ENTRADAS = {
    "diametro_nm": ("Diámetro (nm)", 1, 1000),
    "cuo_pct": ("CuO en película (% p/p)", 0, 15),
    "volumen_ul": ("Volumen líquido (µL)", 0.1, 1000),
    "actividad_relativa": ("Factor de inactivación (× kCW)", 0, 5),
    "carga_inicial": ("Carga inicial (UFC/cm²)", 0, 1000000),
    "limpieza_h": ("Intervalo de limpieza (h)", 0.25, 24),
    "aporte_h": ("Intervalo de aporte (h)", 0.25, 24),
    "carga_aporte": ("Aporte bacteriano (UFC/cm²)", 0, 1000000),
}


@dataclass(frozen=True)
class Punto:
    hora: float
    evento: str
    cobre_mg_cm2: float
    concentracion_mg_l: float
    control_ufc_cm2: float
    recubierto_ufc_cm2: float


@dataclass(frozen=True)
class Resultado:
    puntos: list[Punto]
    auc_control: float
    auc_recubierto: float
    inventario_mg_cm2: float

    @property
    def reduccion_pct(self) -> float | None:
        if self.auc_control > 0:
            return 100 * (1 - self.auc_recubierto / self.auc_control)
        return None

    @property
    def reduccion_log(self) -> float | None:
        if self.auc_control > 0 and self.auc_recubierto > 0:
            return log10(self.auc_control / self.auc_recubierto)
        return None


def validar(escenario: Escenario) -> None:
    for campo, (nombre, minimo, maximo) in ENTRADAS.items():
        valor = getattr(escenario, campo)
        if not isfinite(valor) or not minimo <= valor <= maximo:
            raise ValueError(f"{nombre} debe estar entre {minimo:g} y {maximo:g}.")


def simular(escenario: Escenario, paso_h: float = 0.01) -> Resultado:
    validar(escenario)
    if not 0.001 <= paso_h <= 1:
        raise ValueError("El paso para la cuadratura debe estar entre 0.001 y 1 h.")

    exponente = int(escenario.efecto_tamano)
    factor_tamano = (50 / escenario.diametro_nm) ** exponente
    kh = KH_REFERENCIA * (escenario.cuo_pct / 10) * factor_tamano
    kcw = KCW_REFERENCIA * escenario.actividad_relativa
    area_sobre_volumen = AREA_CM2 / (escenario.volumen_ul * 1e-6)
    inventario = DENSIDAD_G_CM3 * (ESPESOR_UM * 1e-4) * 1000 * (escenario.cuo_pct / 100) * FRACCION_CU
    hora_tope = (inventario / kh) ** 2 if kh else float("inf")

    def cobre(hora: float) -> float:
        return min(kh * sqrt(hora), inventario)

    def integral_cobre(inicio: float, fin: float) -> float:
        # Primitiva de kh√t hasta el tope y liberación acumulada constante después.
        limite = min(fin, hora_tope)
        desde = min(inicio, limite)
        bajo_tope = (2 / 3) * kh * (limite ** 1.5 - desde ** 1.5)
        return bajo_tope + inventario * (fin - max(inicio, limite))

    control = recubierto = escenario.carga_inicial
    puntos = [Punto(0, "inicio", 0, 0, control, recubierto)]
    acumulado_control = acumulado_recubierto = 0.0
    inicio = cobre_ultima_limpieza = 0.0

    for fin, limpia, aporta in tramos(escenario.limpieza_h, escenario.aporte_h, escenario.carga_aporte):
        duracion = fin - inicio
        subdivisiones = max(1, ceil(duracion / paso_h))
        acumulado_control += control * duracion
        carga_anterior = recubierto
        hora_anterior = inicio
        for indice in range(1, subdivisiones + 1):
            hora = fin if indice == subdivisiones else inicio + duracion * indice / subdivisiones
            masa = cobre(hora)
            concentracion = max(0, masa - cobre_ultima_limpieza) * area_sobre_volumen
            exposicion = integral_cobre(inicio, hora) - cobre_ultima_limpieza * (hora - inicio)
            carga = recubierto * exp(-kcw * area_sobre_volumen * max(0, exposicion))
            acumulado_recubierto += (carga_anterior + carga) * (hora - hora_anterior) / 2
            evento = "antes" if hora == fin and (limpia or aporta) else ""
            puntos.append(Punto(hora, evento, masa, concentracion, control, carga))
            hora_anterior, carga_anterior = hora, carga

        ultimo = puntos[-1]
        control = aplicar(control, limpia, aporta, escenario.carga_aporte)
        recubierto = aplicar(ultimo.recubierto_ufc_cm2, limpia, aporta, escenario.carga_aporte)
        concentracion = ultimo.concentracion_mg_l
        if limpia:
            cobre_ultima_limpieza = ultimo.cobre_mg_cm2
            concentracion = 0
        if limpia or aporta:
            evento = etiqueta(limpia, aporta)
            puntos.append(Punto(fin, evento, ultimo.cobre_mg_cm2, concentracion, control, recubierto))
        inicio = fin

    if not kh or not kcw:
        acumulado_recubierto = acumulado_control
    return Resultado(puntos, acumulado_control, acumulado_recubierto, inventario)


def sensibilidad_tamano(escenario: Escenario):
    """Compara el tamaño con las demás condiciones fijadas al escenario activo."""
    for alfa in (True, False):
        for diametro in (25, 50, 100):
            variante = replace(escenario, diametro_nm=diametro, efecto_tamano=alfa)
            yield diametro, int(alfa), simular(variante)
