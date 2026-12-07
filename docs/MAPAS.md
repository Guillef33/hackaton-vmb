# Cartografía territorial

El visor público está en `/mapa/territorio`. Cada mapa de empresa incorpora las mismas capas y conserva la vista Flota para sitios, vehículos y recorridos. Los botones Cuenca, Parque Industrial Capital y Añelo cambian la extensión y las capas iniciales. Desde Capas se pueden combinar fuentes. Al seleccionar una geometría se ve su identificación y procedencia.

| Capa | Fuente y criterio |
| --- | --- |
| Parcelas PIC | Repositorio pic-webgis, `etapa3/gis-data.json`, colección `parcels`. El lote industrial 12 del sector 1 (handle 2F05) identifica el anteproyecto del hackatón. El uso y el sector distinguen lotes con igual número. |
| Calles PIC | Colecciones `roads` y `access` del mismo plano. Los registros representan elementos CAD, entre ellos ejes, bordes y banquinas de proyecto. |
| Parcelas de Añelo | Repositorio invertir-anelo, `public/data/parcels-web.geojson`. Incluye nomenclatura, superficie y clasificación de zona con su confianza cuando está disponible. |
| Zonificación de Añelo | `public/data/zonas_codigo_urbano.geojson` de invertir-anelo. |
| Pozos activos | WFS provincial, `Hidrocarburos:Pozos`, filtro exacto `ESTADO_GIS='Activo'`. La selección abarca la provincia y distintas formaciones. El estado es el del inventario consultado. La producción efectiva requiere medición para un período. |
| Concesiones | WFS provincial, `Hidrocarburos:Concesiones`. Identificación, tipo y operador informados en la capa. |
| Distribución de fluidos | WFS provincial, `Hidrocarburos:VM_Distribucion_Fluidos`. Polígonos interpretados por tipo de fluido de Vaca Muerta. |

Los GeoJSON están en `public/territorio/` en longitud y latitud WGS84. El manifiesto `fuentes.json` conserva la fecha de consulta, las revisiones de ambos repos y los conteos. En la aplicación se descargan las capas seleccionadas. Los círculos regionales agrupan pozos en celdas de pantalla; desde zoom 12 cada punto representa un registro. El fondo de OpenStreetMap requiere conexión.

## Actualizar la cartografía

Con Python 3 y Shapely instalados, desde la raíz del aplicativo, ejecutar con las rutas a los dos checkouts:

```powershell
py scripts/import-territory.py --pic 'C:/proyectos/pic/gpt/pic' --anelo 'C:/proyectos/invertirañelo/invertir-anelo'
```

El importador pagina el WFS, verifica el total y las identidades, selecciona atributos públicos para el visor y valida geometrías. Conserva precisión original donde redondear altera la topología. Para polígonos de origen inválidos, usa la superficie reparada. Los cálculos catastrales y decisiones de campo requieren las fuentes originales.

[Portal de geoservicios provinciales](https://catalogo.neuquen.gov.ar/portal/) · [Hidrocarburos de Neuquén](https://hidrocarburos.energianeuquen.gob.ar/gis) · [Repositorio PIC](https://github.com/javierdicamillo/pic-webgis) · [Repositorio Invertir Añelo](https://github.com/javierdicamillo/invertir-anelo)
