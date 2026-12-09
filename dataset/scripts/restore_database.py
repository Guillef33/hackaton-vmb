"""Restaura la base local desde la copia comprimida del repositorio."""
from pathlib import Path
import gzip
import hashlib
import json
import shutil

ROOT = Path(__file__).resolve().parents[1]


def sha256(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def main():
    metadata = json.loads((ROOT / "database/metadata.json").read_text())
    target = ROOT / "database/dispatch.sqlite"
    expected = metadata["sha256"]
    if target.exists():
        if sha256(target) != expected:
            raise SystemExit("La base local tiene cambios; renombrarla antes de restaurar.")
        print(f"Base lista: {target}")
        return
    temporary = target.with_suffix(".tmp")
    with gzip.open(ROOT / "database/dispatch.sqlite.gz", "rb") as source, temporary.open("wb") as output:
        shutil.copyfileobj(source, output)
    if sha256(temporary) != expected:
        temporary.unlink()
        raise SystemExit("La base restaurada no coincide con la copia esperada.")
    temporary.replace(target)
    print(f"Base restaurada: {target}")


if __name__ == "__main__":
    main()
