# Colección Postman

Importa [postman.json](postman.json) en Postman de escritorio. La variable `base` apunta a `https://api-drf-cieo.onrender.com`. Para una prueba local, cámbiala a `http://127.0.0.1:8000`. Usa el origen sin la barra final ni `/api/`.

## Pruebas con dos cuentas

1. Inicia sesión en la aplicación con dos cuentas de Google distintas. Puedes usar un perfil del navegador para cada cuenta. En la pestaña Red de las herramientas de desarrollo, localiza una solicitud autenticada como `GET /api/yo/` y copia en privado el ID token del encabezado `Authorization`, sin el prefijo `Bearer`.
2. En **Postman Vault**, guarda el ID token de A en `token_cuenta_1` y el de B en `token_cuenta_2`. Si vencen, vuelve a iniciar sesión y actualiza los secretos. La colección exportada usa referencias de Vault. [Uso de secretos de Postman Vault](https://learning.postman.com/docs/use/postman-vault/use-vault-secrets/)
3. Envía las peticiones en orden o ejecuta la colección con Collection Runner de escritorio. Las pruebas guardan los IDs de las respuestas para usarlos en las siguientes peticiones. Cada ejecución completa crea un evento, un asistente de prueba y una inscripción.

## Orden y resultados esperados

1. **Comprobar las cuentas.** `GET /api/yo/` devuelve `200` para A y B con IDs distintos.
2. **Evidencias en Render.** `POST /api/eventos/` sin token devuelve `401`. El mismo endpoint devuelve `201` con A y guarda el ID del evento. B intenta editar ese evento con `PATCH` y recibe `403`.
3. **Autenticación y validación.** `GET /api/yo/` con un token inválido de prueba devuelve `401`. A intenta crear un evento con cupo cero y recibe `400` con un error en `cupo`.
4. **Inscritos y asistencia.** A crea un asistente de prueba y B lo inscribe en el evento de A. Ambas altas devuelven `201`. `GET /api/eventos/{id}/inscritos/` sin token devuelve `200` con la página de inscritos. En `POST /api/inscripciones/{id}/marcar-asistencia/`, A recibe `403` y B recibe `200`. Al repetir ese POST, B recibe `400` con el mensaje de `asistio`.

Los perfiles, las escrituras autenticadas, el rechazo de B al editar el evento de A y el rechazo de A al marcar la inscripción de B requieren cuentas reales al probar Render. El POST anónimo y la petición con token inválido se pueden ejecutar sin cuentas. El GET público se puede probar con el ID de cualquier evento existente. Para las capturas, sigue [las instrucciones de evidencias](../evidencias/README.md).

## Verificador de Python

Desde `backend/`, ejecuta el siguiente comando para revisar las rutas, la paginación, los filtros, las acciones y las evidencias locales.

```sh
python herramientas/verificar.py https://api-drf-cieo.onrender.com --repo ..
```

El verificador comprueba los POST anónimos con estado `401`. Para incluir las validaciones de campos con estado `400`, define `FIREBASE_ID_TOKEN` en el entorno del proceso con el ID token vigente de una cuenta, sin el prefijo `Bearer`. El verificador comprueba primero el token en `/api/yo/`. Si la variable está ausente, indica que las comprobaciones autenticadas quedaron sin ejecutar. Los cruces de permisos entre A y B se comprueban con la colección.
