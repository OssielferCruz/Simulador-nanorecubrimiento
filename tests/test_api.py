import http.client
import json
import threading
import unittest
from http.server import ThreadingHTTPServer

from nanolab import api
from nanolab.servidor import Aplicacion


class ContratoTest(unittest.TestCase):
    def test_modos_y_series(self):
        base = api.calcular({"modo": "meta"})
        self.assertAlmostEqual(base["mitad_h"], 2.60533609)
        self.assertEqual(base["serie"]["columnas"], ["hora", "evento", "control_ufc_cm2", "recubierto_ufc_cm2"])
        self.assertTrue(any(p[1] == "limpieza y aporte" for p in base["serie"]["filas"]))
        tasa = api.calcular({"modo": "tasa", "parametros": {"tasa_h": 0}})
        self.assertEqual(tasa["resumen"]["reduccion_pct"], 0)
        cobre = api.calcular({"modo": "cobre"})
        self.assertAlmostEqual(cobre["resumen"]["cobre_final_ug_cm2"], 0.0214828)
        self.assertEqual(len(cobre["sensibilidad"]), 6)

    def test_estado_y_sin_valores_no_finitos(self):
        vacio = api.calcular({"modo": "meta", "parametros": {"carga_inicial": 0, "carga_aporte": 0}})
        self.assertEqual(vacio["estado"], "sin_carga")
        json.dumps(vacio, allow_nan=False)
        with self.assertRaises(ValueError):
            api.calcular({"modo": "tasa", "parametros": {"tasa_h": float("nan")}})


class ServidorTest(unittest.TestCase):
    def test_http_config_post_y_error(self):
        with ThreadingHTTPServer(("127.0.0.1", 0), Aplicacion) as servidor:
            hilo = threading.Thread(target=servidor.serve_forever, daemon=True)
            hilo.start()
            try:
                with self.subTest("config"):
                    conn = http.client.HTTPConnection("127.0.0.1", servidor.server_port)
                    conn.request("GET", "/api/config")
                    respuesta = conn.getresponse()
                    self.assertEqual(respuesta.status, 200)
                    self.assertEqual(json.load(respuesta)["fijos"]["horizonte_h"], 24)
                for ruta, tipo in (("/", "text/html"), ("/app.js", "text/javascript"), ("/mecanismo.js", "text/javascript"),
                                   ("/estilos.css", "text/css"), ("/assets/recubrimiento.webp", "image/webp")):
                    conn.request("GET", ruta)
                    respuesta = conn.getresponse()
                    self.assertEqual(respuesta.status, 200)
                    self.assertEqual(respuesta.headers.get_content_type(), tipo)
                    self.assertTrue(respuesta.read())
                for payload, esperado in (("{", 400), ('{"modo":"tasa"}', 200), ('{"modo":"otro"}', 422)):
                    conn.request("POST", "/api/simular", body=payload)
                    respuesta = conn.getresponse()
                    self.assertEqual(respuesta.status, esperado)
                    self.assertIsInstance(json.load(respuesta), dict)
                conn.close()
            finally:
                servidor.shutdown()
                hilo.join(timeout=2)
