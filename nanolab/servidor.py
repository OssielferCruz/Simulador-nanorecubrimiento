"""Servidor local de NanoLab. Usa exclusivamente la biblioteca estándar."""

import argparse
import json
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from . import api


WEB = Path(__file__).resolve().parent.parent / "web"
ARCHIVOS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/grafica.js": ("grafica.js", "text/javascript; charset=utf-8"),
    "/mecanismo.js": ("mecanismo.js", "text/javascript; charset=utf-8"),
    "/transporte.js": ("transporte.js", "text/javascript; charset=utf-8"),
    "/estilos.css": ("estilos.css", "text/css; charset=utf-8"),
    "/assets/recubrimiento.webp": ("assets/recubrimiento.webp", "image/webp"),
}


class Aplicacion(BaseHTTPRequestHandler):
    def _enviar(self, estado, cuerpo, tipo):
        self.send_response(estado)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(cuerpo)

    def _json(self, estado, respuesta):
        self._enviar(estado, json.dumps(respuesta, ensure_ascii=False, allow_nan=False).encode("utf-8"),
                     "application/json; charset=utf-8")

    def do_GET(self):
        ruta = urlsplit(self.path).path
        if ruta == "/api/config":
            self._json(200, api.configuracion())
            return
        if ruta in ARCHIVOS:
            nombre, tipo = ARCHIVOS[ruta]
            archivo = WEB / nombre
            if archivo.is_file():
                self._enviar(200, archivo.read_bytes(), tipo)
                return
        self._json(404, {"error": "Recurso inexistente."})

    def do_POST(self):
        if urlsplit(self.path).path != "/api/simular":
            self._json(404, {"error": "Recurso inexistente."})
            return
        try:
            longitud = int(self.headers.get("Content-Length", "0"))
            if not 0 < longitud <= 8192:
                raise ValueError("Tamaño de solicitud inválido.")
            solicitud = json.loads(self.rfile.read(longitud).decode("utf-8"))
        except (UnicodeError, ValueError):
            self._json(400, {"error": "La solicitud debe contener JSON válido (máximo 8 KiB)."})
            return
        try:
            respuesta = api.calcular(solicitud)
        except ValueError as error:
            self._json(422, {"error": str(error)})
            return
        self._json(200, respuesta)


def main():
    parser = argparse.ArgumentParser(description="Simulador web de nanorrecubrimiento CuO")
    parser.add_argument("--puerto", type=int, default=8765)
    parser.add_argument("--abrir", action="store_true", help="abrir el navegador al iniciar")
    opciones = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", opciones.puerto), Aplicacion) as servidor:
        url = f"http://127.0.0.1:{servidor.server_port}/"
        print(f"NanoLab CuO · {url}", flush=True)
        if opciones.abrir:
            Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        try:
            servidor.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
