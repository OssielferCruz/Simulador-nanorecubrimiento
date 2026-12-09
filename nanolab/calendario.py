"""Convenciones temporales compartidas por ambos modelos."""

from decimal import Decimal


HORIZONTE_H = 24
EFICACIA_LIMPIEZA = 0.99


def _horas(intervalo_h, incluir_final):
    intervalo = Decimal(str(intervalo_h))
    horas = {intervalo * numero for numero in range(1, int(HORIZONTE_H / intervalo) + 1)}
    if not incluir_final:
        horas.discard(Decimal(HORIZONTE_H))
    return horas


def tramos(limpieza_h, aporte_h, carga_aporte):
    limpiezas = _horas(limpieza_h, incluir_final=True)
    aportes = _horas(aporte_h, incluir_final=False) if carga_aporte else set()
    for fin in sorted(limpiezas | aportes | {Decimal(HORIZONTE_H)}):
        yield float(fin), fin in limpiezas, fin in aportes


def aplicar(carga, limpia, aporta, carga_aporte):
    if limpia:
        carga *= 1 - EFICACIA_LIMPIEZA
    if aporta:
        carga += carga_aporte
    return carga


def etiqueta(limpia, aporta):
    if limpia and aporta:
        return "limpieza y aporte"
    return "limpieza" if limpia else "aporte"
