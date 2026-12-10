# Simulador de nanorrecubrimiento CuO

Herramienta web de apoyo para la investigación teórico-computacional de una película de poliuretano con nanopartículas de CuO sobre acero inoxidable 316L. Los escenarios comparan superficies con el mismo calendario de limpieza y recontaminación durante 24 horas.

## Abrir el simulador

En Windows, abre **`Iniciar NanoLab.cmd`** y mantén abierta la ventana del servidor durante la demostración. El iniciador abre el navegador con la aplicación. Desde una terminal ubicada en la raíz del repositorio también puedes ejecutar lo siguiente.

```sh
python -B -m nanolab.servidor --abrir
```

La dirección predeterminada es [http://127.0.0.1:8765/](http://127.0.0.1:8765/). Si el puerto está ocupado, añade `--puerto 8766`. El servidor escucha solo en localhost y se detiene con `Ctrl+C`. Se requiere Python 3.10 o posterior y un navegador moderno. El cálculo, los recursos visuales y las exportaciones funcionan sin internet y sin instalar paquetes adicionales.

## Guía para la defensa

1. **Caso base.** Fija una meta ilustrativa del 50 %. Con carga inicial de 100 UFC/cm², aportes de 50 UFC/cm² cada 2 h y limpieza cada 8 h, el modelo obtiene una tasa requerida de aproximadamente **0,266 h⁻¹**. Corresponde a un tiempo de reducción a la mitad de **2,61 h** en una exposición aislada. Las cargas medias son **143,18** y **71,59 UFC/cm²**. Usa el control de tiempo o `Siguiente evento` para llegar a las 8 h y comparar el antes y el después.
2. **Recontaminación.** Usa la tasa base redondeada a tres decimales y cambia a un aporte cada hora. El modo `Tasa conocida` compara el escenario activo con el base a la misma tasa. Lee las medias absolutas junto con el porcentaje para explicar el cambio.
3. **Hipótesis de tamaño.** Abre `Liberación de Cu`, prueba 25 nm y alterna α entre 1 y 0. Compara los tres diámetros de la tabla. Con α = 0, los tres comparten el mismo resultado porque la liberación se parametriza sin dependencia del diámetro.
4. **Control de coherencia.** Con tasa adicional de 0 h⁻¹, la carga recubierta coincide con la del control. En el modo exploratorio, sucede lo mismo al fijar la fracción de CuO en 0 %.

El botón `Guía` aplica los tres primeros escenarios. Dentro de un paso, `Restaurar` recupera sus parámetros iniciales. La meta, la tasa y el diámetro se pueden introducir con el teclado o con sus deslizadores. En `Animación` puedes revisar las etapas de contacto, liberación e inactivación.

`Serie CSV` descarga las trayectorias con los saltos representados como filas antes y después a la misma hora. `Informe JSON` guarda modo, entradas, constantes y métricas. El CSV usa comas como separador y punto decimal. La serie de la meta se muestrea cada 0,04 h como máximo y la de cobre cada 0,01 h como máximo. Las exportaciones conservan los eventos en sus horas exactas.

## Base científica y alcance

**Modelo principal.** Entre eventos, el control conserva su carga y la superficie recubierta sigue `N(t)=N₀·exp(-k·t)`, donde `k` es una tasa aparente adicional en h⁻¹. La limpieza aplica una reducción hipotética del 99 % a ambas superficies y precede al aporte cuando los eventos coinciden. El promedio temporal es el área bajo la curva dividida entre 24 h. La comparación reporta `100·(1 − media recubierta / media control)` cuando el control es positivo. El cálculo inverso utiliza bisección de 0 a 200 h⁻¹ para encontrar la menor tasa que cumple la meta. La aplicación muestra por separado los casos con carga cero y con meta fuera del rango de búsqueda.

**Modelo exploratorio de cobre.** Implementa el apartado 5.3 y su diseño base de 50 nm, 10 % p/p, 50 µm y 6,45 cm². El balance de masa usa la fracción de Cu elemental en CuO. La concentración efectiva se modela en un volumen líquido fijo de 20 µL en el caso base. La limpieza retira el cobre del líquido y conserva la liberación acumulada del material. Los anclajes de 2 mg/L y 3 log a 2 h se adoptaron indirectamente de un sistema de cobre metálico sobre vidrio. [Graham y colaboradores, 2024](https://doi.org/10.1038/s43246-024-00472-w)

**Interpretación.** Los parámetros operativos y las metas son escenarios hipotéticos. La constante aparente es un requisito medible para ensayos futuros. La eficacia de la formulación, la vida útil, el efecto clínico y la transferencia a hospitales de León requieren evidencia independiente. La imagen de la cabecera es una ilustración conceptual generada y está fuera de escala.

## Verificación

```sh
python -B -m unittest discover -s tests -v
```

Las pruebas cubren los resultados base, la precedencia de los eventos, los controles con actividad nula, la sensibilidad al tamaño y el contrato HTTP. El código de simulación está en `nanolab/` y los recursos de la interfaz en `web/`.

## Publicación estática

La versión alojada ejecuta los módulos de `nanolab/` en un Web Worker con Pyodide 0.27.7. El servidor de desarrollo local conserva su API HTTP. Para reproducir la distribución alojable, ejecuta `npm pack pyodide@0.27.7` y después `python deploy/preparar.py pyodide-0.27.7.tgz dist`. El directorio `dist` contiene todos los recursos de ejecución. [Proyecto Pyodide](https://github.com/pyodide/pyodide/tree/0.27.7)
