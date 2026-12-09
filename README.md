# Simulador de nanorrecubrimiento CuO

Herramienta de apoyo para la investigación teórico-computacional de una película de poliuretano con nanopartículas de CuO sobre acero inoxidable 316L. Los escenarios comparan superficies con el mismo calendario de limpieza y recontaminación durante 24 horas.

El modelo principal calcula la inactivación aparente necesaria para alcanzar una meta de reducción de la carga superficial media. El modo de liberación conserva el modelo exploratorio de Higuchi y Chick–Watson del apartado 5.3.

## Verificación del motor

Se requiere Python 3.10 o posterior.

```sh
python -m unittest discover -s tests -v
```
