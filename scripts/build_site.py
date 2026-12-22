#!/usr/bin/env python3
"""
build_site.py

Construye la carpeta pública `_site/` desde cero utilizando una lista blanca
explícita de páginas aprobadas, recursos públicos y ficheros de publicación.
Valida el artefacto resultante antes de subirlo a GitHub Pages:
  - Sin enlaces simbólicos ni archivos ocultos no autorizados.
  - Sin herramientas internas (`creador_*.html`, `scripts/`, `.vscode/`, etc.).
  - Sin archivos sospechosos (`api.js`, fuentes falsas de texto).
  - Destino Formspree exacto y verificado en las páginas de patrocinio.
  - Sin `lucide@latest`, sin `'unsafe-eval'` ni scripts en línea en HTML públicos.
  - `sitemap.xml` bien formado y parseable por ElementTree.

Uso (desde la raíz del repo):
  python3 -I scripts/build_site.py
"""

from __future__ import annotations

import os
import re
import shutil
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / "_site"

APPROVED_FORMSPREE_ENDPOINT = "https://formspree.io/f/mnpvoaqj"
DEPRECATED_FORMSPREE_ID = "xbljykng"

APPROVED_ROOT_FILES = {
    ".nojekyll",
    "CNAME",
    "favicon.ico",
    "robots.txt",
    "sitemap.xml",
    "site.webmanifest",
    "llms.txt",
}

APPROVED_STATIC_HTML = {
    "404.html",
    "about-us.html",
    "blog-en.html",
    "blog.html",
    "equipo.html",
    "evento.html",
    "eventos.html",
    "events.html",
    "for-sponsors.html",
    "index-en.html",
    "index.html",
    "media.html",
    "motostudent-en.html",
    "motostudent.html",
    "ms8.html",
    "news.html",
    "noticia.html",
    "para-patrocinadores.html",
    "patrocinador.html",
    "patrocinadores.html",
    "privacidad.html",
    "privacy.html",
    "sobre-nosotros.html",
    "sponsor.html",
    "sponsors.html",
    "team.html",
    "unete.html",
}

GENERATED_DETAIL_RE = re.compile(
    r"^(?:evento|noticia|news|patrocinador|sponsor)-[A-Za-z0-9._-]+\.html$"
)

APPROVED_ASSET_DIRS = ("css", "data", "docs", "img", "js", "media")

FORBIDDEN_ASSET_NAMES = {
    "api.js",
    "thumbs.db",
    ".ds_store",
}

FORBIDDEN_ASSET_EXTS = {
    ".py",
    ".pyc",
    ".bat",
    ".cmd",
    ".ps1",
    ".sh",
    ".fml",
    ".exe",
    ".dll",
}

FONT_MAGIC_PREFIXES = {
    ".woff2": (b"wOF2",),
    ".woff": (b"wOFF",),
    ".ttf": (b"\x00\x01\x00\x00", b"true", b"OTTO"),
    ".otf": (b"OTTO",),
}


def ensure_not_symlink(path: Path) -> None:
    if path.is_symlink():
        raise RuntimeError(f"Enlace simbólico rechazado: {path}")


def copy_file_checked(src: Path, dst: Path) -> None:
    ensure_not_symlink(src)
    if not src.is_file():
        raise RuntimeError(f"Archivo esperado no encontrado: {src}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst, follow_symlinks=False)


def copy_approved_assets() -> int:
    copied = 0
    assets_root = ROOT / "assets"
    ensure_not_symlink(assets_root)

    for subdir in APPROVED_ASSET_DIRS:
        src_dir = assets_root / subdir
        if not src_dir.exists():
            continue
        ensure_not_symlink(src_dir)
        for dirpath, dirnames, filenames in os.walk(src_dir, followlinks=False):
            current_dir = Path(dirpath)
            ensure_not_symlink(current_dir)
            # Rechazar subdirectorios ocultos o enlaces simbólicos
            for d in list(dirnames):
                child_dir = current_dir / d
                ensure_not_symlink(child_dir)
                if d.startswith(".") or d == "__pycache__":
                    dirnames.remove(d)
            for fname in sorted(filenames):
                src_file = current_dir / fname
                ensure_not_symlink(src_file)
                lower = fname.lower()
                if fname.startswith(".") or lower in FORBIDDEN_ASSET_NAMES:
                    raise RuntimeError(f"Archivo no permitido en assets/: {src_file.relative_to(ROOT)}")
                ext = src_file.suffix.lower()
                if ext in FORBIDDEN_ASSET_EXTS:
                    raise RuntimeError(f"Extensión prohibida en assets/: {src_file.relative_to(ROOT)}")
                if ext in FONT_MAGIC_PREFIXES:
                    header = src_file.read_bytes()[:4]
                    if not any(header.startswith(magic) for magic in FONT_MAGIC_PREFIXES[ext]):
                        raise RuntimeError(
                            f"Archivo de fuente con cabecera inválida (posible texto ofuscado): "
                            f"{src_file.relative_to(ROOT)}"
                        )
                rel = src_file.relative_to(ROOT)
                copy_file_checked(src_file, SITE_DIR / rel)
                copied += 1
    return copied


def verify_site() -> None:
    errors: list[str] = []
    all_files: list[Path] = []

    for dirpath, dirnames, filenames in os.walk(SITE_DIR, followlinks=False):
        pdir = Path(dirpath)
        if pdir.is_symlink():
            errors.append(f"Directorio symlink en _site/: {pdir}")
        for d in dirnames:
            if (pdir / d).is_symlink():
                errors.append(f"Subdirectorio symlink en _site/: {pdir / d}")
        for fname in filenames:
            fpath = pdir / fname
            if fpath.is_symlink():
                errors.append(f"Archivo symlink en _site/: {fpath}")
            all_files.append(fpath)

    rel_paths = sorted(str(p.relative_to(SITE_DIR)).replace("\\", "/") for p in all_files)

    # 1) Prohibir archivos internos o de desarrollo
    for rel in rel_paths:
        base = Path(rel).name.lower()
        if base.startswith("creador_") or base in {"package.json", "package-lock.json", ".gitignore", "api.js"}:
            errors.append(f"Archivo interno/prohibido en _site/: {rel}")
        if rel.startswith((".git/", ".github/", ".vscode/", "scripts/", "node_modules/")):
            errors.append(f"Directorio interno en _site/: {rel}")

    # 2) Verificar destino Formspree exacto en páginas de patrocinio y JS
    for sponsor_file in ("para-patrocinadores.html", "for-sponsors.html", "assets/js/forSponsors.js"):
        p = SITE_DIR / sponsor_file
        if not p.is_file():
            errors.append(f"Falta archivo obligatorio: {sponsor_file}")
            continue
        content = p.read_text(encoding="utf-8")
        if APPROVED_FORMSPREE_ENDPOINT not in content:
            errors.append(f"{sponsor_file} no contiene el destino aprobado {APPROVED_FORMSPREE_ENDPOINT}")
        if DEPRECATED_FORMSPREE_ID in content:
            errors.append(f"{sponsor_file} todavía referencia el ID antiguo {DEPRECATED_FORMSPREE_ID}")

    # 3) Verificar HTML públicos: sin lucide@latest, sin unsafe-eval, sin inline <script>
    inline_script_re = re.compile(r"<script([^>]*)>(.*?)</script>", re.S | re.I)
    for rel in rel_paths:
        if not rel.endswith(".html"):
            continue
        txt = (SITE_DIR / rel).read_text(encoding="utf-8")
        if "lucide@latest" in txt:
            errors.append(f"{rel} carga lucide@latest sin versión fijada")
        if "'unsafe-eval'" in txt:
            errors.append(f"{rel} permite 'unsafe-eval' en CSP")
        if "script-src" in txt:
            csp_match = re.search(r"script-src\s+([^;\"]+)", txt)
            if csp_match and "'unsafe-inline'" in csp_match.group(1):
                errors.append(f"{rel} permite 'unsafe-inline' en script-src")
        for attrs, body in inline_script_re.findall(txt):
            attrs_low = attrs.lower()
            if "src=" not in attrs_low and "application/ld+json" not in attrs_low and body.strip():
                errors.append(f"{rel} contiene un script ejecutable en línea")

    # 4) Verificar sitemap.xml bien formado
    sitemap_path = SITE_DIR / "sitemap.xml"
    if not sitemap_path.is_file():
        errors.append("Falta sitemap.xml en _site/")
    else:
        try:
            ET.parse(sitemap_path)
        except ET.ParseError as exc:
            errors.append(f"sitemap.xml inválido: {exc}")

    if errors:
        print("[ERROR] La validación de _site/ ha fallado:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        sys.exit(1)

    html_count = sum(1 for r in rel_paths if r.endswith(".html"))
    print(f"[OK] _site/ construido y verificado: {len(rel_paths)} archivos ({html_count} HTML públicos)")
    print(f"     Destino Formspree verificado: {APPROVED_FORMSPREE_ENDPOINT}")


def main() -> None:
    if SITE_DIR.exists():
        if SITE_DIR.is_symlink():
            raise RuntimeError("_site no puede ser un enlace simbólico")
        shutil.rmtree(SITE_DIR)
    SITE_DIR.mkdir(parents=True, exist_ok=True)

    # 1) Copiar ficheros raíz de publicación aprobados
    for name in sorted(APPROVED_ROOT_FILES):
        copy_file_checked(ROOT / name, SITE_DIR / name)

    # 2) Copiar páginas HTML estáticas aprobadas
    for name in sorted(APPROVED_STATIC_HTML):
        copy_file_checked(ROOT / name, SITE_DIR / name)

    # 3) Copiar páginas de detalle generadas que cumplan el patrón estricto
    generated_count = 0
    for path in sorted(ROOT.iterdir()):
        if not path.is_file() or path.name in APPROVED_STATIC_HTML:
            continue
        if GENERATED_DETAIL_RE.fullmatch(path.name):
            copy_file_checked(path, SITE_DIR / path.name)
            generated_count += 1

    # 4) Copiar recursos públicos aprobados
    asset_count = copy_approved_assets()

    print(
        f"[INFO] Copiados: {len(APPROVED_ROOT_FILES)} raíz, "
        f"{len(APPROVED_STATIC_HTML)} HTML estáticos, "
        f"{generated_count} HTML generados, {asset_count} recursos en assets/"
    )

    # 5) Verificar integridad del artefacto
    verify_site()


if __name__ == "__main__":
    main()
