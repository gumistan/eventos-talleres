# Evidencias

Las capturas guardadas muestran la secuencia de permisos en Render. El evento creado en el segundo paso tiene ID `13`, el mismo que se usa en el tercero.

- `POST /api/eventos/` sin token devuelve `401`. [01-sin-token-401.png](01-sin-token-401.png)
- `POST /api/eventos/` con la cuenta A devuelve `201` con `id: 13` y `creado_por: 2`. [02-con-token-201.png](02-con-token-201.png)
- `PATCH /api/eventos/13/`, identificado en Postman como la petición de B, devuelve `403` con el mensaje «Solo quien creó este registro puede modificarlo». [03-otro-usuario-403.png](03-otro-usuario-403.png)

Para confirmar qué cuenta usó cada petición, ejecuta `GET /api/yo/` con A y B. El ID de A debe coincidir con `creado_por` y el de B debe ser distinto. Si necesitas reproducir la secuencia, ejecuta la carpeta **Evidencias en Render** en orden y usa en el PATCH el ID devuelto por el POST autenticado. [Colección de Postman](../colecciones/README.md)

En cada captura deben verse el método, la URL de Render y el estado HTTP. Oculta el encabezado `Authorization`, los valores de Vault y cualquier dato personal que no haga falta. Guarda las capturas en PNG con los nombres indicados arriba.
