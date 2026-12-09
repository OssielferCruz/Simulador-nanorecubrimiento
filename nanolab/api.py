"""Contrato JSON de la aplicación web y exportación de resultados."""

from dataclasses import asdict, replace
from math import isfinite

from . import liberacion, operacion
from .calendario import EFICACIA_LIMPIEZA, HORIZONTE_H


VERSION = "1.0"
MODOS = {"meta", "tasa", "cobre"}
CONDICIONES = asdict(operacion.Condiciones())
COBRE = {c: v for c, v in asdict(liberacion.Escenario()).items() if c not in CONDICIONES}
PRESETS = {
    "base": CONDICIONES,
    "contactos": {**CONDICIONES, "aporte_h": 1},
    "sin_aportes": {**CONDICIONES, "carga_aporte": 0},
}
PARAMETROS_FIJOS = {"horizonte_h": HORIZONTE_H, "eficacia_limpieza": EFICACIA_LIMPIEZA}
PARAMETROS_COBRE = {
    "area_cm2": liberacion.AREA_CM2,
    "espesor_um": liberacion.ESPESOR_UM,
    "densidad_g_cm3": liberacion.DENSIDAD_G_CM3,
    "fraccion_cu": liberacion.FRACCION_CU,
    "kh_ref_mg_cm2_h_mitad": liberacion.KH_REFERENCIA,
    "kcw_ref_l_mg_h": liberacion.KCW_REFERENCIA,
}


def configuracion():
    tasa_base, _ = operacion.resolver_meta(operacion.Condiciones(), 50)
    return {"version": VERSION, "condiciones": CONDICIONES, "cobre": COBRE, "escenarios": PRESETS,
            "fijos": PARAMETROS_FIJOS, "meta_inicial_pct": 50, "tasa_inicial_h": 0.5,
            "tasa_meta_base_h": tasa_base}


def _numero(mapa, nombre, predeterminado):
    valor = mapa.get(nombre, predeterminado)
    if type(valor) not in (int, float):
        raise ValueError(f"Se esperaba un número para {nombre}.")
    try:
        valido = isfinite(valor)
    except OverflowError:
        valido = False
    if not valido:
        raise ValueError(f"{nombre} debe ser finito.")
    return valor


def _resumen(r):
    return {"media_control": r.auc_control / HORIZONTE_H, "media_recubierto": r.auc_recubierto / HORIZONTE_H,
            "auc_control": r.auc_control, "auc_recubierto": r.auc_recubierto,
            "reduccion_pct": r.reduccion_pct, "reduccion_log": r.reduccion_log}


def _serie(puntos, con_cobre):
    columnas = ["hora", "evento", "control_ufc_cm2", "recubierto_ufc_cm2"]
    if con_cobre:
        columnas += ["cobre_mg_cm2", "concentracion_mg_l"]
    return {"columnas": columnas, "filas": [[getattr(p, col) for col in columnas] for p in puntos]}


def calcular(solicitud):
    if not isinstance(solicitud, dict):
        raise ValueError("Envía un objeto con el modo y sus parámetros.")
    modo = solicitud.get("modo")
    if not isinstance(modo, str) or modo not in MODOS:
        raise ValueError("Selecciona meta, tasa o cobre.")
    valores = solicitud.get("parametros", {})
    if not isinstance(valores, dict):
        raise ValueError("Los parámetros deben enviarse como un objeto.")
    condiciones = operacion.Condiciones(**{c: _numero(valores, c, base) for c, base in CONDICIONES.items()})
    sensibilidad = []
    comparacion = None
    meta = tasa = None
    estado = "simulada"

    if modo == "cobre":
        parametros = {c: _numero(valores, c, base) for c, base in COBRE.items() if type(base) is not bool}
        alfa = valores.get("efecto_tamano", COBRE["efecto_tamano"])
        if type(alfa) is not bool:
            raise ValueError("La opción de dependencia con el tamaño debe ser verdadera o falsa.")
        escenario = liberacion.Escenario(**asdict(condiciones), **parametros, efecto_tamano=alfa)
        resultado = liberacion.simular(escenario, paso_h=0.01)
        for diametro, exponente, variante in liberacion.sensibilidad_tamano(escenario):
            sensibilidad.append({"diametro_nm": diametro, "alfa": exponente, **_resumen(variante)})
        parametros = asdict(escenario)
    else:
        parametros = asdict(condiciones)
        if modo == "meta":
            meta = _numero(valores, "meta_pct", 50)
            tasa, estado = operacion.resolver_meta(condiciones, meta)
            parametros["meta_pct"] = meta
            for intervalo in sorted({0.5, 1, 2, 4, condiciones.aporte_h}):
                variante = replace(condiciones, aporte_h=intervalo)
                requerida, hallazgo = operacion.resolver_meta(variante, meta)
                sensibilidad.append({"aporte_h": intervalo, "tasa_h": requerida,
                                     "mitad_h": operacion.tiempo_mitad(requerida), "estado": hallazgo})
        else:
            tasa = _numero(valores, "tasa_h", 0.5)
            parametros["tasa_h"] = tasa
        aplicada = operacion.MAX_TASA_H if estado == "fuera_de_rango" else (tasa or 0)
        resultado = operacion.simular(condiciones, aplicada)
        if modo == "tasa":
            base = operacion.simular(operacion.Condiciones(), aplicada)
            comparacion = _resumen(base)

    resumen = _resumen(resultado)
    if modo == "cobre":
        resumen["cobre_final_ug_cm2"] = 1000 * resultado.puntos[-1].cobre_mg_cm2
        resumen["inventario_ug_cm2"] = 1000 * resultado.inventario_mg_cm2
    return {"version": VERSION, "modo": modo, "estado": estado, "entradas": parametros, "resumen": resumen,
            "tasa_h": tasa, "tasa_aplicada_h": aplicada if modo != "cobre" else None,
            "mitad_h": operacion.tiempo_mitad(tasa), "comparacion_base": comparacion,
            "constantes": {**PARAMETROS_FIJOS, **(PARAMETROS_COBRE if modo == "cobre" else {"tasa_max_h": operacion.MAX_TASA_H})},
            "sensibilidad": sensibilidad, "serie": _serie(resultado.puntos, con_cobre=modo == "cobre")}
