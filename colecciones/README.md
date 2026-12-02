# Colecciones

## Evidencias de permisos con Postman

1. Importa `postman.json` y, en las variables de la colección, pon en `base` la URL pública de Render sin la barra final ni `/api/`.
2. En **Postman Vault**, crea dos secretos locales llamados `token_cuenta_1` y `token_cuenta_2`. Guarda en cada uno el ID token de Firebase de una cuenta de Google distinta, sin el prefijo `Bearer`. Puedes limitar ambos secretos al dominio de la API. [Documentación de Postman Vault](https://learning.postman.com/docs/use/postman-vault/postman-vault-secrets/)
3. Ejecuta las dos peticiones de la carpeta **Comprobar las cuentas**. Ambas deben devolver `200` y sus respuestas deben mostrar IDs de usuario distintos.
4. Envía en orden las peticiones de **Evidencias en Render**. El `POST` que responde `201` guarda el ID del evento en `evento_id` para que el `PATCH` use exactamente ese evento.

Guarda las capturas en `evidencias/` como `01-sin-token-401.png`, `02-con-token-201.png` y `03-otro-usuario-403.png`. Deja a la vista el método, la URL de Render y el estado HTTP. Mantén ocultos los valores de los tokens.

## Otros clientes

Guarda aquí la colección de peticiones que usaste para navegar tu API.

- **Bruno**: crea la colección dentro de esta carpeta, por ejemplo en `colecciones/bruno/`. Bruno guarda cada petición como un archivo `.bru`; súbelos tal cual.
- **Postman**: exporta la colección (*Export > Collection v2.1*) y guárdala como `colecciones/postman.json`.
- **Insomnia**: exporta la colección y guárdala como `colecciones/insomnia.json` o `.yaml`.

Usa una variable para la URL base, por ejemplo `{{base}}` con el valor `https://tu-api.onrender.com`, así la misma colección sirve contra tu Codespace y contra Render.
