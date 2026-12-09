"""Empaqueta NanoLab para un alojamiento estático con Pyodide 0.27.7."""

import argparse
import shutil
import tarfile
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archivo_pyodide", type=Path)
    parser.add_argument("destino", type=Path)
    args = parser.parse_args()
    raiz = Path(__file__).resolve().parent.parent
    destino = args.destino
    shutil.copytree(raiz / "web", destino, dirs_exist_ok=True)
    for archivo in ("motor-worker.js", "transporte.js"):
        shutil.copy2(raiz / "deploy" / archivo, destino / archivo)
    python = destino / "python"
    python.mkdir(exist_ok=True)
    for modulo in ("__init__", "api", "calendario", "liberacion", "operacion"):
        shutil.copy2(raiz / "nanolab" / f"{modulo}.py", python)
    runtime = destino / "runtime"
    runtime.mkdir(exist_ok=True)
    with tarfile.open(args.archivo_pyodide, "r:gz") as tar:
        for archivo in ("pyodide.mjs", "pyodide.asm.js", "pyodide.asm.wasm", "pyodide-lock.json",
                        "python_stdlib.zip", "package.json", "README.md"):
            with tar.extractfile(f"package/{archivo}") as origen, (runtime / archivo).open("wb") as salida:
                shutil.copyfileobj(origen, salida)


if __name__ == "__main__":
    main()
