# Decisiones del grupo C

## Seguridad y permisos

Usamos Firebase Authentication para entrar con Google y evitar que nuestra API maneje contraseñas. React envía el ID token en `Authorization: Bearer`. Antes de buscar o crear al usuario de Django, verificamos con Firebase Admin la firma, el proyecto, la vigencia y la revocación del token. Exigimos que el acceso sea con Google y que el correo esté verificado. Identificamos a cada persona por el proyecto y su UID de Firebase.

Dejamos públicas las listas, los detalles y los inscritos. Para escribir exigimos sesión, asignamos `creado_por` en el servidor y comprobamos quién creó el registro. Para marcar asistencia, cuenta el creador de la inscripción. Respondemos `401` si falta una credencial válida en una operación protegida y `403` si la persona autenticada carece de permiso. El admin conserva su acceso con usuario y contraseña, sesión por cookie y protección CSRF. Las cuentas de Firebase quedan sin contraseña utilizable ni permisos administrativos.

Dejamos que Firebase conserve la sesión en el navegador y la recupere al recargar. React comparte ese estado mediante Context. Al salir usamos `signOut` para cerrar la sesión en ese navegador. Un token ya emitido puede seguir siendo válido hasta que venza o se revoque.

## Secretos y configuración pública

Tratamos como privados `FIREBASE_SERVICE_ACCOUNT`, `SECRET_KEY`, `DATABASE_URL` y `DJANGO_SUPERUSER_PASSWORD`. Su lugar es el entorno del backend, en Render o en el entorno local según corresponda. Para probar con tokens reales usamos variables privadas o Vault, fuera de la colección y del repositorio.

`VITE_API_URL` y `VITE_FIREBASE_*`, incluida `VITE_FIREBASE_API_KEY`, son configuración pública que recibe el navegador. Se definen en Vercel y en `frontend/.env.local` para desarrollo. `FIREBASE_PROJECT_ID` identifica el proyecto en el backend. Dejamos los archivos `.env.example` sin credenciales.

## Qué corregimos del código generado

Hicimos pública la consulta de inscritos y corregimos la acción que daba al creador del evento el permiso de marcar asistencia. Activamos la comprobación de revocación y distinguimos las credenciales rechazadas de los fallos del proveedor (`503`). También corregimos la validación que permitía inscribir a otra persona en un evento pasado al cambiar solo el asistente.

Probamos los permisos y las validaciones en bases locales de SQLite y PostgreSQL. Para las pruebas de autenticación, simulamos las respuestas de Firebase. En Render, documentamos el `401` de un POST sin token, el `201` al crear el evento `13` y el `403` que rechazó una edición de ese mismo evento por falta de permiso.
