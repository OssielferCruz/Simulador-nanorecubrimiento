"""Modelo de inactivación aparente y cálculo inverso de una meta operativa."""

from dataclasses import dataclass
from math import ceil, exp, expm1, isfinite, log

from .calendario import HORIZONTE_H, aplicar, etiqueta, tramos
from .liberacion import ENTRADAS, Punto, Resultado


MAX_TASA_H = 200
MAX_META_PCT = 99
PASO_SERIE_H = 0.04


@dataclass(frozen=True)
class Condiciones:
    carga_inicial: float = 100
    limpieza_h: float = 8
    aporte_h: float = 2
    carga_aporte: float = 50


def validar(condiciones):
    for campo in Condiciones.__dataclass_fields__:
        nombre, minimo, maximo = ENTRADAS[campo]
        valor = getattr(condiciones, campo)
        if not isfinite(valor) or not minimo <= valor <= maximo:
            raise ValueError(f"{nombre} debe estar entre {minimo:g} y {maximo:g}.")


def _resolver(condiciones, tasa_h, guardar_serie):
    control = recubierto = condiciones.carga_inicial
    puntos = [Punto(0, "inicio", 0, 0, control, recubierto)] if guardar_serie else []
    auc_control = auc_recubierto = inicio = 0.0
    for fin, limpia, aporta in tramos(condiciones.limpieza_h, condiciones.aporte_h, condiciones.carga_aporte):
        duracion = fin - inicio
        factor = exp(-tasa_h * duracion)
        integral = -expm1(-tasa_h * duracion) / tasa_h if tasa_h else duracion
        auc_control += control * duracion
        auc_recubierto += recubierto * integral
        if guardar_serie:
            pasos = max(1, ceil(duracion / PASO_SERIE_H))
            for i in range(1, pasos + 1):
                dt = duracion * i / pasos
                hora = fin if i == pasos else inicio + dt
                evento = "antes" if i == pasos and (limpia or aporta) else ""
                puntos.append(Punto(hora, evento, 0, 0, control, recubierto * exp(-tasa_h * dt)))
        control = aplicar(control, limpia, aporta, condiciones.carga_aporte)
        recubierto = aplicar(recubierto * factor, limpia, aporta, condiciones.carga_aporte)
        if guardar_serie and (limpia or aporta):
            puntos.append(Punto(fin, etiqueta(limpia, aporta), 0, 0, control, recubierto))
        inicio = fin
    return Resultado(puntos, auc_control, auc_recubierto, 0)


def simular(condiciones: Condiciones, tasa_h: float) -> Resultado:
    validar(condiciones)
    if not isfinite(tasa_h) or not 0 <= tasa_h <= MAX_TASA_H:
        raise ValueError(f"La tasa debe estar entre 0 y {MAX_TASA_H} h⁻¹.")
    return _resolver(condiciones, tasa_h, guardar_serie=True)


def resolver_meta(condiciones: Condiciones, meta_pct: float) -> tuple[float | None, str]:
    """Busca la menor tasa que satisface la meta dentro del rango de cálculo."""
    validar(condiciones)
    if not isfinite(meta_pct) or not 0 <= meta_pct <= MAX_META_PCT:
        raise ValueError(f"La meta debe estar entre 0 y {MAX_META_PCT} %.")
    sin_efecto = _resolver(condiciones, 0, guardar_serie=False)
    if not sin_efecto.auc_control:
        return None, "sin_carga"
    if not meta_pct:
        return 0, "alcanzada"
    objetivo = sin_efecto.auc_control * (1 - meta_pct / 100)
    bajo, alto = 0.0, float(MAX_TASA_H)
    if _resolver(condiciones, alto, guardar_serie=False).auc_recubierto > objetivo:
        return None, "fuera_de_rango"
    for _ in range(48):
        medio = (bajo + alto) / 2
        if _resolver(condiciones, medio, guardar_serie=False).auc_recubierto <= objetivo:
            alto = medio
        else:
            bajo = medio
    return alto, "alcanzada"


def tiempo_mitad(tasa_h: float | None) -> float | None:
    return log(2) / tasa_h if tasa_h else None
