# Evidencias

Ejecuta la carpeta **Evidencias en Render** de la [colección Postman](../colecciones/README.md) en el orden indicado. Guarda una captura de cada respuesta en esta carpeta.

- `01-sin-token-401.png` muestra `POST /api/eventos/` sin token y la respuesta `401`.
- `02-con-token-201.png` muestra `POST /api/eventos/` con la cuenta A y la respuesta `201` que incluye el ID del evento creado.
- `03-otro-usuario-403.png` muestra `PATCH /api/eventos/{id}/` con la cuenta B sobre ese mismo evento y la respuesta `403`.

En cada captura deben verse el método, la URL de Render y el estado HTTP. Oculta el encabezado `Authorization`, los valores de Vault y cualquier dato personal que no haga falta. Mantén los nombres indicados aunque uses la extensión `.jpg`, `.jpeg` o `.webp`.
