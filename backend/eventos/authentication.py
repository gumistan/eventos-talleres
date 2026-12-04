
import json
import logging
import os
from hashlib import sha256
from threading import Lock

import firebase_admin
from firebase_admin import auth, credentials, exceptions
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from google.auth.exceptions import RefreshError, TransportError
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import APIException, AuthenticationFailed


class FirebaseNoDisponible(APIException):
    status_code = 503
    default_detail = "No se pudo verificar la sesión en este momento."


logger = logging.getLogger(__name__)
_firebase_lock = Lock()


def obtener_app_firebase():
    if not settings.FIREBASE_PROJECT_ID:
        logger.warning("Firebase: falta configurar FIREBASE_PROJECT_ID.")
        raise FirebaseNoDisponible()

    cuenta_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT")

    if not cuenta_json:
        logger.warning("Firebase: falta configurar FIREBASE_SERVICE_ACCOUNT.")
        raise FirebaseNoDisponible()

    with _firebase_lock:
        try:
            return firebase_admin.get_app("eventos")
        except ValueError:
            try:
                datos_cuenta = json.loads(cuenta_json)
                credencial = credentials.Certificate(datos_cuenta)

                return firebase_admin.initialize_app(
                    credencial,
                    options={
                        "projectId": settings.FIREBASE_PROJECT_ID
                    },
                    name="eventos",
                )
            except (ValueError, TypeError):
                logger.exception("Firebase: credenciales de servicio no válidas.")
                raise FirebaseNoDisponible()


class FirebaseAuthentication(BaseAuthentication):
    def authenticate(self, request):
        cabecera = get_authorization_header(request).split()

        if not cabecera:
            return None

        if len(cabecera) != 2 or cabecera[0].lower() != b"bearer":
            raise AuthenticationFailed(
                "Envía el ID token de Firebase como Bearer."
            )

        try:
            token = cabecera[1].decode("ascii")
        except UnicodeDecodeError as exc:
            raise AuthenticationFailed("El ID token de Firebase es inválido.") from exc

        try:
            datos = auth.verify_id_token(
                token,
                app=obtener_app_firebase(),
                check_revoked=True,
            )
        except (
            auth.InvalidIdTokenError,  # Incluye tokens vencidos y revocados.
            auth.UserDisabledError,
            auth.UserNotFoundError,
        ) as exc:
            raise AuthenticationFailed(
                "La sesión de Firebase es inválida, venció o ya no está activa."
            ) from exc
        except (exceptions.FirebaseError, RefreshError, TransportError) as exc:
            logger.warning(
                "Firebase: falló la verificación de la sesión (%s).",
                type(exc).__name__,
            )
            raise FirebaseNoDisponible() from exc

        correo = datos.get("email")

        if (
            datos.get("firebase", {}).get("sign_in_provider") != "google.com"
            or datos.get("email_verified") is not True
            or not correo
        ):
            raise AuthenticationFailed(
                "Inicia sesión con una cuenta de Google verificada."
            )

        identidad = f"{settings.FIREBASE_PROJECT_ID}:{datos['uid']}"
        username = f"firebase:{sha256(identidad.encode()).hexdigest()}"

        usuario, _ = get_user_model().objects.get_or_create(
            username=username,
            defaults={
                "email": correo,
                "first_name": (datos.get("name") or correo)[:150],
                "password": make_password(None),
            },
        )

        if not usuario.is_active or usuario.is_staff or usuario.is_superuser:
            raise AuthenticationFailed(
                "Esta cuenta no puede iniciar sesión con Firebase."
            )

        return usuario, datos

    def authenticate_header(self, request):
        return "Bearer"


class FirebaseAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = FirebaseAuthentication
    name = "firebaseBearer"

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT"
        }
