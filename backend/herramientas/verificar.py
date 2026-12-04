#!/usr/bin/env python3
"""
Verificador del contrato mínimo de la API.

Uso:
    python herramientas/verificar.py https://api-drf-cieo.onrender.com
    python herramientas/verificar.py https://api-drf-cieo.onrender.com --repo ..

Revisa tu API desplegada leyendo su propio esquema OpenAPI (/api/schema/),
así que funciona con cualquier dominio. Con --repo revisa además la carpeta
de evidencias y la colección de tu cliente de APIs.

Exporta FIREBASE_ID_TOKEN con un ID token de Firebase válido para incluir las
pruebas de validación 400. Las comprobaciones públicas no usan ese token.

Solo usa la biblioteca estándar de Python: no hay que instalar nada.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

VERDE, ROJO, AMARILLO, GRIS, FIN = "\033[32m", "\033[31m", "\033[33m", "\033[90m", "\033[0m"
resultados = []
RECURSOS = {
    "eventos": {"nombre", "fecha", "lugar", "cupo"},
    "asistentes": {"nombre", "correo", "programa"},
    "inscripciones": {"evento", "asistente"},
}
EVIDENCIAS = ("01-sin-token-401", "02-con-token-201", "03-otro-usuario-403")


def ok(titulo, detalle=""):
    resultados.append(True)
    print(f"{VERDE}✔{FIN} {titulo}" + (f" {GRIS}· {detalle}{FIN}" if detalle else ""))


def falla(titulo, detalle=""):
    resultados.append(False)
    print(f"{ROJO}✘ {titulo}{FIN}" + (f"\n    {detalle}" if detalle else ""))


def aviso(texto):
    print(f"{AMARILLO}!{FIN} {texto}")


def pedir(url, metodo="GET", cuerpo=None, timeout=30, acepta="application/json", *, token=None):
    """Devuelve (código, encabezados, texto). No lanza excepción por 4xx/5xx."""
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request(url, data=datos, method=metodo)
    req.add_header("Accept", acepta)
    req.add_header("User-Agent", "verificador-api-drf")
    if datos is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_unredirected_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode("utf-8", "replace")


def como_json(texto):
    try:
        return json.loads(texto)
    except ValueError:
        return None


def despertar(base):
    """Render apaga el servicio gratis tras 15 minutos sin uso; tarda cerca de un minuto en volver."""
    for intento in range(1, 5):
        try:
            codigo, _, _ = pedir(f"{base}/api/", timeout=60)
            return codigo
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            aviso(f"Intento {intento}: la API no responde todavía ({e.__class__.__name__}). Esperando…")
            time.sleep(10)
    return None


def es_pagina(datos):
    return (
        isinstance(datos, dict)
        and {"count", "next", "previous", "results"} <= datos.keys()
        and isinstance(datos["count"], int)
        and isinstance(datos["results"], list)
    )


def comprobar_post(base, token):
    # Un cuerpo vacío alcanza las validaciones solo si la solicitud está autenticada.
    for recurso in RECURSOS:
        codigo, _, _ = pedir(f"{base}/api/{recurso}/", "POST", {})
        titulo = f"POST /api/{recurso}/ sin token devuelve 401"
        if codigo == 401:
            ok(titulo)
        else:
            falla(titulo, f"Respondió {codigo}.")

    if not token:
        aviso("Validación 400 omitida. Exporta FIREBASE_ID_TOKEN con un ID token válido.")
        return

    codigo, _, texto = pedir(f"{base}/api/yo/", token=token)
    perfil = como_json(texto)
    if codigo != 200 or not isinstance(perfil, dict) or "id" not in perfil:
        falla("FIREBASE_ID_TOKEN identifica una cuenta en /api/yo/", f"Respondió {codigo}.")
        aviso("Validación 400 omitida hasta confirmar la autenticación.")
        return
    ok("FIREBASE_ID_TOKEN identifica una cuenta en /api/yo/")

    for recurso, campos in RECURSOS.items():
        codigo, _, texto = pedir(f"{base}/api/{recurso}/", "POST", {}, token=token)
        datos = como_json(texto)
        titulo = f"POST /api/{recurso}/ vacío y autenticado devuelve 400 por campo"
        if codigo == 400 and isinstance(datos, dict) and all(datos.get(campo) for campo in campos):
            ok(titulo, ", ".join(sorted(campos)))
        else:
            falla(titulo, f"Respondió {codigo}. Campos esperados: {', '.join(sorted(campos))}.")


def main():
    ap = argparse.ArgumentParser(description="Verifica el contrato mínimo de tu API.")
    ap.add_argument("url", help="URL pública de tu API, por ejemplo https://mi-api.onrender.com")
    ap.add_argument("--repo", help="ruta a tu repositorio para revisar evidencias y colección")
    args = ap.parse_args()
    base = args.url.rstrip("/")
    if base.endswith("/api"):
        base = base[:-4]
    partes = urlsplit(base)
    if partes.scheme not in {"http", "https"} or not partes.hostname:
        ap.error("Indica una URL HTTP o HTTPS de la API.")
    token = os.environ.get("FIREBASE_ID_TOKEN", "").strip()
    if token and partes.scheme == "http" and partes.hostname not in {"localhost", "127.0.0.1", "::1"}:
        ap.error("Usa HTTPS para enviar FIREBASE_ID_TOKEN a una API remota.")

    print(f"\nVerificando {base}\n")

    # 1. ¿Responde?
    codigo = despertar(base)
    if codigo is None:
        falla("La API responde en /api/", "No hubo respuesta después de varios intentos. Revisa el log de Render.")
        return resumen()
    if codigo != 200:
        falla("La API responde en /api/", f"Respondió {codigo}. Revisa que el router esté incluido en config/urls.py.")
        return resumen()
    ok("La API responde en /api/")

    # 2. Raíz del router
    _, _, texto = pedir(f"{base}/api/")
    raiz = como_json(texto)
    recursos = {
        nombre for nombre, url in (raiz.items() if isinstance(raiz, dict) else ())
        if isinstance(url, str) and urlsplit(url).path == f"/api/{nombre}/"
    }
    faltantes = RECURSOS.keys() - recursos
    if not faltantes:
        ok("La raíz lista eventos, asistentes e inscripciones")
    else:
        falla("La raíz lista eventos, asistentes e inscripciones",
              f"Faltan recursos: {', '.join(sorted(faltantes))}.")

    # 3. DEBUG apagado
    codigo, _, texto = pedir(f"{base}/esta-ruta-no-existe-xyz/")
    if codigo == 404 and "URLconf" not in texto and "Traceback" not in texto:
        ok("DEBUG está desactivado en producción")
    else:
        falla("DEBUG está desactivado en producción",
              "La página de error muestra detalles internos. En Render no definas DEBUG=True.")

    # 4. Esquema OpenAPI
    codigo, _, texto = pedir(f"{base}/api/schema/?format=json")
    esquema = como_json(texto) if codigo == 200 else None
    rutas = (esquema or {}).get("paths", {})
    if rutas:
        ok("El esquema OpenAPI se publica en /api/schema/", f"{len(rutas)} rutas")
    else:
        falla("El esquema OpenAPI se publica en /api/schema/", f"Respondió {codigo}.")

    # 5. Swagger
    codigo, _, texto = pedir(f"{base}/api/docs/", acepta="text/html")
    if codigo == 200 and "swagger" in texto.lower():
        ok("La documentación Swagger carga en /api/docs/")
    else:
        falla("La documentación Swagger carga en /api/docs/", f"Respondió {codigo}.")

    # 6. Listas paginadas
    paginas = {}
    for nombre in RECURSOS:
        codigo, _, texto = pedir(f"{base}/api/{nombre}/")
        datos = como_json(texto)
        if codigo == 200 and es_pagina(datos):
            paginas[nombre] = datos
    sin_paginar = RECURSOS.keys() - paginas.keys()
    if not sin_paginar:
        ok("Todas las listas vienen paginadas", "count, next, previous y results")
    else:
        falla("Todas las listas vienen paginadas",
              f"Sin paginar o con error: {', '.join(sorted(sin_paginar))}.")

    # 7. Filtros, búsqueda y orden
    parametros = rutas.get("/api/eventos/", {}).get("get", {}).get("parameters", [])
    nombres = {p.get("name") for p in parametros if p.get("in") == "query"}
    filtros = {"search", "ordering", "lugar"} - nombres
    if not filtros:
        ok("El listado de eventos declara filtro, búsqueda y orden", "lugar, search y ordering")
    else:
        falla("El listado de eventos declara filtro, búsqueda y orden",
              f"Faltan parámetros de consulta: {', '.join(sorted(filtros))}.")

    # 8. Acciones propias
    acciones = (
        ("get", "inscritos", r"/api/eventos/\{[^/{}]+\}/inscritos/"),
        ("post", "marcar-asistencia", r"/api/inscripciones/\{[^/{}]+\}/marcar-asistencia/"),
    )
    for metodo, nombre, patron in acciones:
        titulo = f"OpenAPI declara {metodo.upper()} {nombre} como acción de detalle"
        if any(re.fullmatch(patron, ruta) and metodo in operaciones for ruta, operaciones in rutas.items()):
            ok(titulo)
        else:
            falla(titulo)

    eventos = paginas.get("eventos", {}).get("results", [])
    if eventos and isinstance(eventos[0], dict) and isinstance(eventos[0].get("id"), int):
        ruta = f"/api/eventos/{eventos[0]['id']}/inscritos/"
        codigo, _, texto = pedir(f"{base}{ruta}")
        if codigo == 200 and es_pagina(como_json(texto)):
            ok("GET inscritos es público y paginado", ruta)
        else:
            falla("GET inscritos es público y paginado", f"{ruta} respondió {codigo}.")
    else:
        aviso("GET inscritos omitido. Se necesita un evento visible en el listado público.")

    # 9. Comprobar el permiso y la validación por separado.
    comprobar_post(base, token)

    # 10. Enlaces con https
    if partes.scheme == "https":
        for nombre, datos in paginas.items():
            siguiente = datos["next"]
            if isinstance(siguiente, str) and siguiente.startswith("http://"):
                aviso(f"Paginación de {nombre} con HTTP. Revisa SECURE_PROXY_SSL_HEADER en settings.py.")

    # 11. Repositorio
    if args.repo:
        revisar_repo(Path(args.repo))

    return resumen()


def revisar_repo(repo):
    print()
    carpeta = repo / "evidencias"
    imagenes = {
        p.stem for p in carpeta.glob("*")
        if p.is_file() and p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
    }
    faltan = [nombre for nombre in EVIDENCIAS if nombre not in imagenes]
    if not faltan:
        ok("La carpeta evidencias/ tiene las tres capturas de permisos")
    else:
        falla("La carpeta evidencias/ tiene las tres capturas de permisos", f"Faltan: {', '.join(faltan)}.")

    col = repo / "colecciones"
    bruno = list(col.rglob("*.bru"))
    otros = [p for p in col.rglob("*") if p.suffix.lower() in {".json", ".yaml", ".yml"}]
    if bruno or otros:
        ok("La colección del cliente de APIs está en colecciones/",
           f"{len(bruno)} peticiones de Bruno" if bruno else f"{len(otros)} archivos exportados")
    else:
        falla("La colección del cliente de APIs está en colecciones/",
              "No encontré archivos .bru ni una exportación .json o .yaml.")


def resumen():
    total, bien = len(resultados), sum(resultados)
    color = VERDE if bien == total else (AMARILLO if bien >= total / 2 else ROJO)
    print(f"\n{color}{bien} de {total} verificaciones pasaron.{FIN}\n")
    return 0 if bien == total else 1


if __name__ == "__main__":
    sys.exit(main())
