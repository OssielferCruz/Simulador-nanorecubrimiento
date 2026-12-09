import unittest
from dataclasses import replace

from nanolab import liberacion, operacion


class OperacionTest(unittest.TestCase):
    def test_meta_base(self):
        escenario = operacion.Condiciones()
        tasa, estado = operacion.resolver_meta(escenario, 50)
        self.assertEqual(estado, "alcanzada")
        self.assertAlmostEqual(tasa, 0.2660490457)
        r = operacion.simular(escenario, tasa)
        self.assertAlmostEqual(r.auc_control / 24, 143.175)
        self.assertAlmostEqual(r.auc_recubierto / 24, 71.5875)
        self.assertAlmostEqual(r.reduccion_pct, 50)
        self.assertLess(operacion.simular(escenario, tasa - 0.0001).reduccion_pct, 50)

    def test_control_y_calendario_compartido(self):
        r = operacion.simular(operacion.Condiciones(limpieza_h=8.4, aporte_h=2.1), 0)
        self.assertEqual(r.reduccion_pct, 0)
        self.assertTrue(all(p.control_ufc_cm2 == p.recubierto_ufc_cm2 for p in r.puntos))
        antes, despues = [p for p in r.puntos if p.hora == 8.4]
        self.assertEqual(despues.evento, "limpieza y aporte")
        self.assertAlmostEqual(despues.control_ufc_cm2, antes.control_ufc_cm2 * 0.01 + 50)

    def test_limites_meta(self):
        base = operacion.Condiciones()
        sin_carga = replace(base, carga_inicial=0, carga_aporte=0)
        self.assertEqual(operacion.resolver_meta(sin_carga, 50), (None, "sin_carga"))
        self.assertEqual(operacion.resolver_meta(base, 0), (0, "alcanzada"))
        extremo = replace(base, limpieza_h=0.25, aporte_h=0.25)
        self.assertEqual(operacion.resolver_meta(extremo, 99), (None, "fuera_de_rango"))
        with self.assertRaises(ValueError):
            operacion.simular(base, -1)


class LiberacionTest(unittest.TestCase):
    def test_reproduce_escenario_exploratorio(self):
        r = liberacion.simular(liberacion.Escenario())
        self.assertAlmostEqual(r.reduccion_pct, 88.42288, places=4)
        self.assertAlmostEqual(r.puntos[-1].cobre_mg_cm2, 2.1482800714e-5, places=12)
        self.assertEqual(r.puntos[-1].evento, "limpieza")
        self.assertFalse(r.puntos[-1].concentracion_mg_l)
        self.assertTrue(all(0 <= p.cobre_mg_cm2 <= r.inventario_mg_cm2 for p in r.puntos))

    def test_sensibilidad_y_cuo_cero(self):
        base = liberacion.Escenario()
        variantes = {(d, a): r.reduccion_pct for d, a, r in liberacion.sensibilidad_tamano(base)}
        self.assertGreater(variantes[25, 1], variantes[100, 1])
        self.assertEqual(variantes[25, 0], variantes[100, 0])
        self.assertEqual(liberacion.simular(replace(base, cuo_pct=0)).reduccion_pct, 0)
