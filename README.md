# Eventos y talleres — Grupo C

Monorepo de eventos, inscripciones y asistencia. La API está en `backend/` con Django REST Framework. La interfaz de `frontend/` usa React, Vite e inicio de sesión con Google mediante Firebase Authentication.

- [Repositorio en GitHub](https://github.com/gumistan/eventos-talleres)
- [Aplicación en Vercel](https://eventos-talleres-tawny.vercel.app/eventos)
- [API en Render](https://api-drf-cieo.onrender.com/api/)

## Requisitos

- Python 3.13, según `.python-version`.
- Node.js 24 LTS desde 24.12, con npm.
- Un proyecto Firebase con una aplicación web y el proveedor Google habilitado. En Firebase Authentication, agrega el host donde abres el frontend a **Dominios autorizados**, por ejemplo `localhost` para desarrollo o `eventos-talleres-tawny.vercel.app` para producción. [Configurar Google en Firebase Authentication](https://firebase.google.com/docs/auth/web/google-signin)

## Desarrollo local

### Backend

Prepara el entorno de Django en Bash desde la raíz del repositorio.

```bash
python3.13 -m venv .venv
source .venv/bin/activate
cd backend
python -m pip install -r requirements.txt
cp .env.example .env
```

Django lee las variables del proceso. Edita `backend/.env` y carga sus variables desde `backend/` con Bash.

```bash
set -a
source ./.env
set +a
```

Para habilitar el login de la API, define `FIREBASE_PROJECT_ID` con el ID del proyecto Firebase. `FIREBASE_SERVICE_ACCOUNT` debe contener el **JSON completo**, con los saltos de la clave privada representados tal como vienen en el JSON original. Cárgalo desde un archivo privado fuera del repositorio.

```bash
FIREBASE_SERVICE_ACCOUNT="$(cat /ruta/privada/firebase-service-account.json)" &&
  export FIREBASE_SERVICE_ACCOUNT
```

Con las variables exportadas en esa terminal, aplica las migraciones e inicia Django.

```bash
python manage.py migrate && python manage.py runserver
```

En PowerShell, prepara el entorno desde la raíz y asigna las variables al proceso con `$env:`. Consulta `backend/.env.example` para las demás variables.

```powershell
py -3.13 -m venv .venv
Set-Location backend
..\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:DEBUG = 'True'
$env:FIREBASE_PROJECT_ID = 'ID_DE_TU_PROYECTO'
$env:FIREBASE_SERVICE_ACCOUNT = Get-Content -LiteralPath 'C:\ruta\privada\firebase-service-account.json' -Raw -Encoding utf8 -ErrorAction Stop
..\.venv\Scripts\python.exe manage.py migrate
if ($LASTEXITCODE -ne 0) { throw 'No se pudieron aplicar las migraciones.' }
..\.venv\Scripts\python.exe manage.py runserver
```

Para trabajar solo con lecturas públicas, puedes omitir las dos variables de Firebase y el comando que carga el JSON. Django usa SQLite en `backend/db.sqlite3` cuando `DATABASE_URL` está sin definir. Para usar el admin local, crea un usuario con `python manage.py createsuperuser` desde `backend/`, con el mismo intérprete.

Con `DEBUG=True` fuera de Render, puedes omitir `SECRET_KEY` para usar la clave de desarrollo.

La API local está en `http://127.0.0.1:8000/api/`. Swagger está en `/api/docs/` y el admin en `/admin/`.

### Frontend

Abre otra terminal en la raíz del repositorio para preparar el frontend.

```bash
cd frontend
npm ci
cp .env.example .env.local
```

En PowerShell, usa `Copy-Item .env.example .env.local` para la copia. Vite toma el origen de Django y la configuración web de Firebase de `frontend/.env.local`.

- `VITE_API_URL=http://127.0.0.1:8000` para usar Django localmente. Escribe el origen sin `/api/` ni barra final. Los endpoints que recibe `apiFetch` ya incluyen `/api/`.
- Las seis variables `VITE_FIREBASE_*` de la configuración de la aplicación web de Firebase. Usa el mismo proyecto que en `FIREBASE_PROJECT_ID` del backend.

Vite carga `.env.local` al iniciar. Reinicia Vite después de cambiarlo. Las variables `VITE_*` se incluyen en el código que recibe el navegador y deben contener solo configuración pública. Conserva el JSON de cuenta de servicio, `SECRET_KEY`, `DATABASE_URL` y la contraseña del admin en el backend. [Variables de entorno de Vite](https://vite.dev/guide/env-and-mode)

```bash
npm run dev -- --strictPort
```

Abre `http://localhost:5173/eventos`. Con `DEBUG=True`, Django permite los orígenes locales `http://localhost:5173` y `http://127.0.0.1:5173` para las rutas `/api/`.

### Codespaces

El Dev Container instala las dependencias de ambos directorios, ejecuta las migraciones desde `backend/` y reenvía los puertos 8000 y 5173. Configura Firebase como en desarrollo local. Si abres las URL reenviadas en el navegador, exporta sus orígenes HTTPS antes de iniciar cada servidor.

```bash
# En backend/, después de exportar sus variables
export CORS_ALLOWED_ORIGINS="https://${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
python manage.py runserver 0.0.0.0:8000

# En otra terminal, desde frontend/
export VITE_API_URL="https://${CODESPACE_NAME}-8000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
export __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS="${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
npm run dev -- --host 0.0.0.0 --strictPort
```

Autoriza también el host reenviado de Vite en Firebase. Para que el frontend consulte la API desde otro origen, usa un puerto 8000 accesible para el navegador. Si el puerto HTTPS privado requiere autenticación adicional, usa el reenvío a `localhost` desde VS Code o ajusta la visibilidad del puerto según las políticas de tu equipo. [Hosts permitidos en Vite](https://vite.dev/config/server-options#server-allowedhosts)

## Despliegue

### Render · Django y Postgres

`render.yaml` usa `backend` como directorio raíz y fija Python 3.13.18. El comando de compilación es `bash build.sh` y el de inicio es `python -m gunicorn config.wsgi:application`. Gunicorn usa el `PORT` de Render.

El backend toma sus variables de **Environment** del servicio.

- `FIREBASE_PROJECT_ID` con el ID del proyecto Firebase y `FIREBASE_SERVICE_ACCOUNT` con el contenido del JSON privado.
- `CORS_ALLOWED_ORIGINS=https://eventos-talleres-tawny.vercel.app`. Para varios frontends, separa sus orígenes con comas. Cada origen incluye el esquema y omite la ruta `/eventos`.
- `DATABASE_URL` con la conexión a Postgres y `SECRET_KEY` con una clave privada. El Blueprint enlaza la base y genera la clave. Render también proporciona `RENDER` y `RENDER_EXTERNAL_HOSTNAME`.
- `DJANGO_SUPERUSER_USERNAME`, `DJANGO_SUPERUSER_EMAIL` y `DJANGO_SUPERUSER_PASSWORD` si quieres crear el admin inicial. Para omitir la creación, deja el nombre de usuario sin definir. Una vez creado, el build conserva ese administrador y su contraseña.

En Render y en otros entornos con `DEBUG=False`, Django exige una `SECRET_KEY` distinta de la clave de desarrollo. En **Environment** del servicio de Render, verifica que figure la variable y mantén su valor enmascarado. El arranque de la nueva versión confirma que la clave superó esta validación. [Variables de entorno en Render](https://render.com/docs/configure-environment-variables)

Render usa `DEBUG=False` por defecto. El Blueprint declara `WEB_CONCURRENCY=2`. Si el servicio ya existe, añade en el panel las variables marcadas con `sync: false`. [Variables y secretos del Blueprint](https://render.com/docs/blueprint-spec#prompting-for-secret-values)

El build instala dependencias, recolecta archivos estáticos y aplica las migraciones. Si una migración detecta inscripciones duplicadas, el log muestra los IDs que hay que resolver. Un fallo al crear el administrador también detiene el build.

### Vercel · React y Vite

Configura **Root Directory** en `frontend`, el preset **Vite** y Node.js **24.x**. Usa `npm ci` para instalar, `npm run build` para compilar y `dist` como salida. `frontend/vercel.json` dirige las rutas de React a `index.html`. [Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite)

Configura las variables públicas de `frontend/.env.example` en **Environment Variables** de Vercel.

- `VITE_API_URL=https://api-drf-cieo.onrender.com`.
- Las seis variables `VITE_FIREBASE_*` de la aplicación web Firebase.

Vuelve a desplegar el frontend al cambiar estas variables, ya que Vite las incorpora al compilar. [Variables de entorno de Vercel](https://vercel.com/docs/environment-variables)

## Verificación

Ejecuta los chequeos de Django desde `backend/`.

```bash
python manage.py check
python manage.py test
python herramientas/verificar.py https://api-drf-cieo.onrender.com --repo ..
```

Desde `frontend/`, ejecuta `npm run build`. Para verificar el flujo autenticado, entra con Google en el frontend y comprueba que `GET /api/yo/` responde con tu perfil. La API espera `Authorization: Bearer` con el ID token de Firebase. Si la API devuelve `503` al verificar la sesión, revisa las variables de Firebase del backend y el log del servicio.

La colección de Postman y su configuración están en [`colecciones/`](colecciones/).
