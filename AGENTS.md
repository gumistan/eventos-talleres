# Eventos y talleres · Grupo C

## Proyecto y comandos

- `backend/` contiene la API Django REST Framework. Usa Python 3.13, SQLite por defecto en desarrollo y PostgreSQL en Render.
- `frontend/` contiene la aplicación React con Vite. Usa Node.js 24 y se publica en Vercel.
- Desde `backend/`, con el entorno virtual activo, instala con `python -m pip install -r requirements.txt`. Aplica migraciones con `python manage.py migrate` e inicia con `python manage.py runserver`. Comprueba con `python manage.py check` y `python manage.py test`.
- Desde `frontend/`, instala con `npm ci`, inicia con `npm run dev -- --strictPort` y comprueba con `npm run lint` y `npm run build`.
- Sigue `README.md` y los `.env.example` para configurar ambos lados. Django lee las variables del proceso. Vite carga `frontend/.env.local`.

## Reglas del grupo C

- Eventos es el recurso principal. Conserva la búsqueda, los filtros y la paginación del servidor, con 10 registros por página.
- Las listas, los detalles y el listado de inscritos son públicos. Crear, editar, borrar y ejecutar acciones POST requiere autenticación. `/api/yo/` requiere sesión.
- El frontend inicia sesión con Google mediante Firebase Authentication y envía el ID token en `Authorization: Bearer`. La API verifica el token antes de operar. Django Admin conserva su inicio de sesión habitual con usuario y contraseña.
- El servidor asigna `creado_por` a partir del usuario autenticado. Solo el creador de cada registro puede editarlo, borrarlo o ejecutar su acción POST. Para marcar asistencia, comprueba el creador de la inscripción mediante `self.get_object()`. La interfaz usa `es_creador` para mostrar los controles.
- Conserva el cupo mínimo de 1, el límite de inscritos y la unicidad por evento y asistente. Impide nuevas inscripciones en eventos pasados. En la API, `asistio` es de solo lectura y cambia mediante `marcar-asistencia`.
- Devuelve `401` cuando falte una credencial válida, `403` cuando el usuario autenticado carezca de permiso y `400` con mensajes en español asociados al campo para errores de validación. Una asistencia repetida devuelve `400` en `asistio`.
- Usa la maqueta como referencia visual y conserva el comportamiento funcional. Guarda las credenciales privadas en el entorno del backend y usa variables o Vault para los tokens de prueba. Nunca subas credenciales, tokens reales ni archivos de entorno con secretos.

## Flujo de trabajo

- Registra cada tarea en un issue real de GitHub y trabaja en una rama propia desde `main`. Vincula el issue en el pull request.
- Antes de modificar archivos, revisa el código y presenta un plan breve con el alcance, los archivos y las pruebas. Espera aprobación. Mantén los cambios y el commit dentro de la tarea.
- Antes de mezclar, revisa el diff y pide a otro integrante que revise y apruebe el pull request.
- Al terminar, indica qué cambió y por qué, qué archivos se modificaron, qué pruebas se ejecutaron y qué queda pendiente. Distingue las pruebas locales o simuladas de las realizadas con Google y el despliegue reales.
