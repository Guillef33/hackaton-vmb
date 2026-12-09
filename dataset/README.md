# Dataset del demo industrial

El repositorio conserva la base completa comprimida en `database/dispatch.sqlite.gz`. La base SQLite descomprimida y las cachés de Python están excluidas de Git.

Desde la raíz del repositorio, restaurar con Python 3.11 o posterior:

```bash
python3 dataset/scripts/restore_database.py
```

El script crea `dataset/database/dispatch.sqlite` y verifica su SHA-256. Si ya existe una base con cambios, solicita renombrarla para preservarla.

Contiene 17 tablas del escenario **Empresa Industrial Demo**, con 10.000 pedidos ficticios, catálogo, stock, vehículos, decisiones y resultados simulados. Los destinos se vinculan con identificadores de activos geográficos públicos; no representan relaciones comerciales reales.

La base sirve para preparar fixtures y entrenar un modelo experimental. Los tiempos y costos del escenario son sintéticos y no validan desempeño operativo real.
