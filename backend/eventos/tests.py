from datetime import timedelta
from hashlib import sha256
from unittest.mock import patch

from django.contrib.auth import SESSION_KEY, get_user_model
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from firebase_admin import auth, exceptions
from google.auth.exceptions import RefreshError, TransportError
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from .models import Asistente, Evento, Inscripcion


@override_settings(FIREBASE_PROJECT_ID="eventos-pruebas")
class PermisosAPITests(APITestCase):
    def setUp(self):
        identidades = {
            f"token-{uid}": {
                "uid": uid,
                "name": uid.upper(),
                "email": f"{uid}@example.com",
                "email_verified": True,
                "firebase": {"sign_in_provider": "google.com"},
            }
            for uid in ("a", "b")
        }
        self.enterContext(patch("eventos.authentication.obtener_app_firebase"))
        self.enterContext(
            patch(
                "eventos.authentication.auth.verify_id_token",
                side_effect=lambda token, *, app, check_revoked: identidades[token],
            )
        )
        self.cliente_a = APIClient()
        self.cliente_a.credentials(HTTP_AUTHORIZATION="Bearer token-a")
        self.cliente_b = APIClient()
        self.cliente_b.credentials(HTTP_AUTHORIZATION="Bearer token-b")

        self.evento = self.crear(
            self.cliente_a,
            "evento",
            {
                "nombre": "Taller",
                "fecha": (timezone.now() + timedelta(days=1)).isoformat(),
                "lugar": "Salón",
                "cupo": 10,
            },
        )
        self.asistente = self.crear(
            self.cliente_a,
            "asistente",
            {
                "nombre": "Asistente",
                "correo": "asistente@example.com",
                "programa": "Ingeniería",
            },
        )
        self.inscripcion = self.crear(
            self.cliente_b,
            "inscripcion",
            {
                "evento": self.evento["id"],
                "asistente": self.asistente["id"],
                "creado_por": self.evento["creado_por"],
            },
        )
        self.assertNotEqual(self.inscripcion["creado_por"], self.evento["creado_por"])
        self.url_inscritos = reverse("evento-inscritos", args=[self.evento["id"]])
        self.url_asistencia = reverse(
            "inscripcion-marcar-asistencia", args=[self.inscripcion["id"]]
        )

    def crear(self, cliente, recurso, datos):
        respuesta = cliente.post(reverse(f"{recurso}-list"), datos, format="json")
        self.assertEqual(respuesta.status_code, status.HTTP_201_CREATED, respuesta.data)
        return respuesta.data

    def test_detalles_conservan_el_contrato_json(self):
        usuario_a = get_user_model().objects.get(email="a@example.com")
        usuario_b = get_user_model().objects.get(email="b@example.com")
        casos = {
            "evento": {
                "id": self.evento["id"],
                "nombre": "Taller",
                "descripcion": "",
                "fecha": self.evento["fecha"],
                "lugar": "Salón",
                "cupo": 10,
                "cupos_disponibles": 9,
                "creado_por": usuario_a.pk,
                "creado_por_nombre": "A",
                "es_creador": False,
            },
            "asistente": {
                "id": self.asistente["id"],
                "nombre": "Asistente",
                "correo": "asistente@example.com",
                "programa": "Ingeniería",
                "creado_por": usuario_a.pk,
            },
            "inscripcion": {
                "id": self.inscripcion["id"],
                "evento": self.evento["id"],
                "evento_nombre": "Taller",
                "asistente": self.asistente["id"],
                "asistente_nombre": "Asistente",
                "fecha_inscripcion": self.inscripcion["fecha_inscripcion"],
                "asistio": False,
                "creado_por": usuario_b.pk,
            },
        }
        for recurso, esperado in casos.items():
            with self.subTest(recurso=recurso):
                respuesta = self.client.get(reverse(f"{recurso}-detail", args=[esperado["id"]]))
                self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
                datos = respuesta.json()
                self.assertEqual(datos, esperado)
                for campo, valor in esperado.items():
                    self.assertIs(type(datos[campo]), type(valor), campo)

        usuario_a.first_name = ""
        usuario_a.save(update_fields=["first_name"])
        detalle = self.client.get(reverse("evento-detail", args=[self.evento["id"]])).json()
        self.assertEqual(detalle["creado_por_nombre"], usuario_a.get_username())

    def test_detalles_preservan_nulos_en_registros_sin_creador(self):
        for recurso, modelo, registro in (
            ("evento", Evento, self.evento),
            ("asistente", Asistente, self.asistente),
            ("inscripcion", Inscripcion, self.inscripcion),
        ):
            with self.subTest(recurso=recurso):
                modelo.objects.filter(pk=registro["id"]).update(creado_por=None)
                respuesta = self.client.get(reverse(f"{recurso}-detail", args=[registro["id"]]))
                self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
                datos = respuesta.json()
                self.assertIsNone(datos["creado_por"])
                if recurso == "evento":
                    self.assertIsNone(datos["creado_por_nombre"])
                    self.assertIs(datos["es_creador"], False)

    def test_post_y_patch_ignoran_los_campos_de_solo_lectura(self):
        autor = self.evento["creado_por"]
        autor_ajeno = {"creado_por": self.inscripcion["creado_por"]}
        campos_evento = {
            **autor_ajeno, "creado_por_nombre": "Otro autor", "es_creador": False, "cupos_disponibles": 100,
        }
        evento = self.crear(self.cliente_a, "evento", {
            "nombre": "Segundo taller", "lugar": "Aula", "fecha": self.evento["fecha"], "cupo": 6,
            **campos_evento,
        })
        asistente = self.crear(self.cliente_a, "asistente", {
            "nombre": "Otra persona", "correo": "otra@example.com", "programa": "Ingeniería",
            **autor_ajeno,
        })
        campos_inscripcion = {
            **autor_ajeno, "evento_nombre": "Otro evento", "asistente_nombre": "Otro asistente",
            "asistio": True, "fecha_inscripcion": self.evento["fecha"],
        }
        inscripcion = self.crear(self.cliente_a, "inscripcion", {
            "evento": self.evento["id"], "asistente": asistente["id"], **campos_inscripcion,
        })
        self.assertNotEqual(inscripcion["fecha_inscripcion"], campos_inscripcion["fecha_inscripcion"])
        casos = (
            ("evento", evento, campos_evento, {
                "creado_por": autor, "creado_por_nombre": "A", "es_creador": True, "cupos_disponibles": 6,
            }),
            ("asistente", asistente, autor_ajeno, {"creado_por": autor}),
            ("inscripcion", inscripcion, campos_inscripcion, {
                "creado_por": autor, "evento_nombre": "Taller", "asistente_nombre": "Otra persona",
                "asistio": False, "fecha_inscripcion": inscripcion["fecha_inscripcion"],
            }),
        )
        for recurso, creado, entrada, esperado in casos:
            with self.subTest(recurso=recurso):
                self.assertEqual({campo: creado[campo] for campo in esperado}, esperado)
                ruta = reverse(f"{recurso}-detail", args=[creado["id"]])
                respuesta = self.cliente_a.patch(ruta, entrada, format="json")
                self.assertEqual(respuesta.status_code, status.HTTP_200_OK, respuesta.data)
                datos = respuesta.json()
                self.assertEqual({campo: datos[campo] for campo in esperado}, esperado)
                self.assertEqual(self.client.get(ruta).json()["creado_por"], autor)

    def test_inscritos_es_publico_y_es_creador_depende_de_la_inscripcion(self):
        casos = (
            ("visitante", self.client, False),
            ("creador del evento", self.cliente_a, False),
            ("creador de la inscripción", self.cliente_b, True),
        )
        for rol, cliente, es_creador in casos:
            with self.subTest(rol=rol):
                respuesta = cliente.get(self.url_inscritos)
                self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
                self.assertEqual(respuesta.data["count"], 1)
                inscrito, = respuesta.data["results"]
                self.assertEqual(
                    inscrito,
                    {
                        "id": self.asistente["id"],
                        "nombre": self.asistente["nombre"],
                        "correo": self.asistente["correo"],
                        "programa": self.asistente["programa"],
                        "creado_por": self.asistente["creado_por"],
                        "inscripcion_id": self.inscripcion["id"],
                        "asistio": False,
                        "inscripcion_creado_por": self.inscripcion["creado_por"],
                        "es_creador": es_creador,
                    },
                )
                self.assertIs(inscrito["es_creador"], es_creador)

    def test_visitante_no_es_creador_de_una_inscripcion_sin_creador(self):
        Inscripcion.objects.filter(pk=self.inscripcion["id"]).update(creado_por=None)

        respuesta = self.client.get(self.url_inscritos)

        self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
        self.assertIs(respuesta.data["results"][0]["es_creador"], False)

    def test_marcar_asistencia_sin_sesion_devuelve_401(self):
        respuesta = self.client.post(self.url_asistencia)

        self.assertEqual(respuesta.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(respuesta.headers["WWW-Authenticate"], "Bearer")
        self.assertFalse(Inscripcion.objects.get(pk=self.inscripcion["id"]).asistio)

    def test_creador_del_evento_no_puede_marcar_asistencia_ajena(self):
        respuesta = self.cliente_a.post(self.url_asistencia)

        self.assertEqual(respuesta.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Inscripcion.objects.get(pk=self.inscripcion["id"]).asistio)

    def test_creador_de_inscripcion_puede_marcar_asistencia_una_vez(self):
        respuesta = self.cliente_b.post(self.url_asistencia)

        self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
        self.assertIs(respuesta.data["asistio"], True)
        self.assertTrue(Inscripcion.objects.get(pk=self.inscripcion["id"]).asistio)

        repetida = self.cliente_b.post(self.url_asistencia)

        self.assertEqual(repetida.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            repetida.data, {"asistio": "La asistencia ya se encuentra registrada"}
        )

    def test_crud_publico_para_leer_y_restringido_para_escribir(self):
        otro_asistente = self.crear(
            self.cliente_a,
            "asistente",
            {
                "nombre": "Otro asistente",
                "correo": "otro@example.com",
                "programa": "Ingeniería",
            },
        )
        casos = (
            ("inscripcion", self.inscripcion, {"asistente": otro_asistente["id"]}),
            ("asistente", self.asistente, {"nombre": "Nombre actualizado"}),
            ("evento", self.evento, {"lugar": "Auditorio"}),
        )
        for recurso, registro, cambios in casos:
            with self.subTest(recurso=recurso):
                lista = reverse(f"{recurso}-list")
                detalle = reverse(f"{recurso}-detail", args=[registro["id"]])
                creador, otro_usuario = (
                    (self.cliente_b, self.cliente_a)
                    if recurso == "inscripcion"
                    else (self.cliente_a, self.cliente_b)
                )
                self.assertEqual(self.client.get(lista).status_code, status.HTTP_200_OK)
                self.assertEqual(
                    self.client.get(detalle).status_code, status.HTTP_200_OK
                )
                self.assertEqual(
                    self.client.post(lista, cambios, format="json").status_code,
                    status.HTTP_401_UNAUTHORIZED,
                )
                for cliente, esperado in (
                    (self.client, status.HTTP_401_UNAUTHORIZED),
                    (otro_usuario, status.HTTP_403_FORBIDDEN),
                ):
                    self.assertEqual(
                        cliente.patch(detalle, cambios, format="json").status_code,
                        esperado,
                    )
                    self.assertEqual(cliente.delete(detalle).status_code, esperado)

                actualizado = creador.patch(detalle, cambios, format="json")
                self.assertEqual(actualizado.status_code, status.HTTP_200_OK)
                for campo, valor in cambios.items():
                    self.assertEqual(actualizado.data[campo], valor)
                self.assertEqual(actualizado.data["creado_por"], registro["creado_por"])
                self.assertEqual(
                    creador.delete(detalle).status_code, status.HTTP_204_NO_CONTENT
                )
                self.assertEqual(
                    self.client.get(detalle).status_code, status.HTTP_404_NOT_FOUND
                )

    def test_admin_conserva_el_inicio_de_sesion_de_django(self):
        usuario = get_user_model().objects.create_superuser(
            "admin", password="clave-de-pruebas"
        )
        inicio = reverse("admin:index")
        login = reverse("admin:login")

        self.assertRedirects(
            self.client.get(inicio), f"{login}?next={inicio}", fetch_redirect_response=False
        )
        respuesta = self.client.post(
            login,
            {"username": "admin", "password": "clave-de-pruebas", "next": inicio},
        )

        self.assertRedirects(respuesta, inicio, fetch_redirect_response=False)
        self.assertEqual(self.client.session[SESSION_KEY], str(usuario.pk))


class EsquemaAPITests(APITestCase):
    def test_esquema_publico_declara_tipos_y_solo_lectura(self):
        respuesta = self.client.get(reverse("schema"), {"format": "json"})
        self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
        esquemas = respuesta.json()["components"]["schemas"]
        entero = {"type": "integer", "readOnly": True}
        booleano = {"type": "boolean", "readOnly": True}
        texto = {"type": "string", "readOnly": True}
        creador = {**entero, "nullable": True}
        esperados = {
            "Evento": {
                "creado_por": creador,
                "creado_por_nombre": {**texto, "nullable": True},
                "cupos_disponibles": entero,
                "es_creador": booleano,
            },
            "Asistente": {"creado_por": creador},
            "Inscripcion": {
                "creado_por": creador, "evento_nombre": texto, "asistente_nombre": texto,
            },
            "Inscrito": {
                "creado_por": creador, "inscripcion_creado_por": creador, "es_creador": booleano,
            },
        }
        for modelo, campos in esperados.items():
            with self.subTest(modelo=modelo):
                propiedades = esquemas[modelo]["properties"]
                self.assertEqual({campo: propiedades[campo] for campo in campos}, campos)


@override_settings(FIREBASE_PROJECT_ID="eventos-pruebas")
class AutenticacionFirebaseTests(APITestCase):
    def setUp(self):
        self.url = reverse("yo")
        self.obtener_app = self.enterContext(
            patch("eventos.authentication.obtener_app_firebase", autospec=True)
        )
        self.verificar_token = self.enterContext(
            patch("eventos.authentication.auth.verify_id_token", autospec=True)
        )
        self.identidad = {
            "uid": "google-123",
            "email": "persona@example.com",
            "name": "Persona",
            "email_verified": True,
            "firebase": {"sign_in_provider": "google.com"},
        }

    def consultar_perfil(self, cabecera="Bearer token-pruebas"):
        return self.client.get(self.url, HTTP_AUTHORIZATION=cabecera)

    def test_google_verificado_puede_consultar_perfil_con_chequeo_de_revocacion(self):
        self.verificar_token.return_value = self.identidad

        respuesta = self.consultar_perfil()

        self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
        self.verificar_token.assert_called_once_with(
            "token-pruebas", app=self.obtener_app.return_value, check_revoked=True
        )
        usuario = get_user_model().objects.get()
        self.assertEqual(
            respuesta.data,
            {"id": usuario.pk, "nombre": "Persona", "correo": "persona@example.com"},
        )
        identidad = sha256(b"eventos-pruebas:google-123").hexdigest()
        self.assertEqual(usuario.username, f"firebase:{identidad}")
        self.assertFalse(usuario.has_usable_password())
        self.assertFalse(usuario.is_staff)
        self.assertFalse(usuario.is_superuser)

    def test_sesiones_rechazadas_por_firebase_devuelven_401_sin_crear_usuarios(self):
        rechazos = (
            auth.InvalidIdTokenError("Token inválido"),
            auth.ExpiredIdTokenError("Token vencido", None),
            auth.RevokedIdTokenError("Token revocado"),
            auth.UserDisabledError("Cuenta deshabilitada"),
            auth.UserNotFoundError("Cuenta eliminada"),
        )
        for error in rechazos:
            with self.subTest(error=type(error).__name__):
                self.verificar_token.side_effect = error

                respuesta = self.consultar_perfil()

                self.assertEqual(respuesta.status_code, status.HTTP_401_UNAUTHORIZED)
                self.assertEqual(respuesta.headers["WWW-Authenticate"], "Bearer")
                self.assertFalse(get_user_model().objects.exists())

    def test_identidad_sin_proveedor_google_o_correo_verificado_devuelve_401(self):
        cambios = (
            {"firebase": {"sign_in_provider": "password"}},
            {"email_verified": False},
            {"email": None},
        )
        for datos in cambios:
            with self.subTest(datos=datos):
                self.verificar_token.return_value = {**self.identidad, **datos}

                respuesta = self.consultar_perfil()

                self.assertEqual(respuesta.status_code, status.HTTP_401_UNAUTHORIZED)
                self.assertFalse(get_user_model().objects.exists())

    def test_cabecera_malformada_devuelve_401_sin_consultar_firebase(self):
        for cabecera in ("Basic token", "Bearer", "Bearer inválido"):
            with self.subTest(cabecera=cabecera):
                respuesta = self.consultar_perfil(cabecera)

                self.assertEqual(respuesta.status_code, status.HTTP_401_UNAUTHORIZED)
                self.verificar_token.assert_not_called()
                self.assertFalse(get_user_model().objects.exists())

    def test_fallos_del_proveedor_devuelven_503_sin_crear_usuarios(self):
        fallos = (
            auth.CertificateFetchError("Certificados inaccesibles", None),
            exceptions.UnavailableError("Servicio no disponible"),
            exceptions.DeadlineExceededError("Tiempo de espera agotado"),
            exceptions.InternalError("Error interno del proveedor"),
            TransportError("Fallo de transporte de Google Auth"),
            RefreshError("No se pudieron renovar las credenciales de servicio"),
        )
        for error in fallos:
            with self.subTest(error=type(error).__name__):
                self.verificar_token.side_effect = error

                with self.assertLogs("eventos.authentication", level="WARNING"):
                    respuesta = self.consultar_perfil()

                self.assertEqual(respuesta.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
                self.assertFalse(get_user_model().objects.exists())

    def test_error_inesperado_del_codigo_se_propaga(self):
        self.verificar_token.side_effect = ValueError("Error inesperado")

        with self.assertRaisesRegex(ValueError, "Error inesperado"):
            self.consultar_perfil()

        self.assertFalse(get_user_model().objects.exists())


class ValidacionInscripcionTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        usuarios = get_user_model().objects
        cls.organizador = usuarios.create_user(username="organizador")
        cls.propietario = usuarios.create_user(username="propietario-inscripcion")
        ahora = timezone.now()
        cls.evento_pasado = Evento.objects.create(
            nombre="Taller pasado",
            fecha=ahora - timedelta(days=1),
            lugar="Salón",
            cupo=3,
            creado_por=cls.organizador,
        )
        cls.evento_futuro = Evento.objects.create(
            nombre="Taller futuro",
            fecha=ahora + timedelta(days=1),
            lugar="Salón",
            cupo=3,
            creado_por=cls.organizador,
        )
        cls.asistente = Asistente.objects.create(
            nombre="Asistente", correo="asistente@example.com", programa="Ingeniería"
        )
        cls.otro_asistente = Asistente.objects.create(
            nombre="Otro asistente", correo="otro@example.com", programa="Ingeniería"
        )
        cls.inscripcion_pasada = Inscripcion.objects.create(
            evento=cls.evento_pasado, asistente=cls.asistente, creado_por=cls.propietario
        )
        cls.inscripcion_futura = Inscripcion.objects.create(
            evento=cls.evento_futuro, asistente=cls.asistente, creado_por=cls.propietario
        )

    def setUp(self):
        self.client.force_authenticate(user=self.propietario)

    def actualizar(self, inscripcion, datos):
        url = reverse("inscripcion-detail", args=[inscripcion.pk])
        return self.client.patch(url, datos, format="json")

    def test_rechaza_crear_una_inscripcion_en_un_evento_pasado(self):
        respuesta = self.client.post(
            reverse("inscripcion-list"),
            {"evento": self.evento_pasado.pk, "asistente": self.otro_asistente.pk},
            format="json",
        )

        self.assertEqual(respuesta.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            respuesta.data, {"evento": ["No es posible inscribirse, el evento ya pasó"]}
        )
        self.assertFalse(
            self.evento_pasado.inscripciones.filter(asistente=self.otro_asistente).exists()
        )

    def test_rechaza_cambiar_el_asistente_de_una_inscripcion_pasada(self):
        cambio = {"asistente": self.otro_asistente.pk}
        for datos in (cambio, {**cambio, "evento": self.evento_pasado.pk}):
            with self.subTest(datos=datos):
                respuesta = self.actualizar(self.inscripcion_pasada, datos)

                self.assertEqual(respuesta.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(
                    respuesta.data,
                    {"asistente": ["No es posible inscribirse, el evento ya pasó"]},
                )
                self.inscripcion_pasada.refresh_from_db()
                self.assertEqual(self.inscripcion_pasada.asistente_id, self.asistente.pk)

    def test_rechaza_mover_una_inscripcion_a_otro_evento_pasado(self):
        destino = Evento.objects.create(
            nombre="Otro taller pasado",
            fecha=self.evento_pasado.fecha - timedelta(days=1),
            lugar="Salón",
            cupo=3,
        )
        for inscripcion in (self.inscripcion_pasada, self.inscripcion_futura):
            with self.subTest(origen=inscripcion.evento_id):
                origen_id = inscripcion.evento_id
                respuesta = self.actualizar(inscripcion, {"evento": destino.pk})

                self.assertEqual(respuesta.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(
                    respuesta.data,
                    {"evento": ["No es posible inscribirse, el evento ya pasó"]},
                )
                inscripcion.refresh_from_db()
                self.assertEqual(inscripcion.evento_id, origen_id)

    def test_repetir_la_combinacion_actual_no_genera_un_duplicado(self):
        for inscripcion in (self.inscripcion_pasada, self.inscripcion_futura):
            mismo_evento = {"evento": inscripcion.evento_id}
            mismo_asistente = {"asistente": inscripcion.asistente_id}
            casos = ({}, mismo_evento, mismo_asistente, {**mismo_evento, **mismo_asistente})
            for datos in casos:
                with self.subTest(inscripcion=inscripcion.pk, datos=datos):
                    respuesta = self.actualizar(inscripcion, datos)

                    self.assertEqual(respuesta.status_code, status.HTTP_200_OK)
                    self.assertEqual(respuesta.data["evento"], inscripcion.evento_id)
                    self.assertEqual(respuesta.data["asistente"], inscripcion.asistente_id)

    def test_rechaza_duplicados_al_crear_o_cambiar_el_asistente(self):
        Inscripcion.objects.create(
            evento=self.evento_futuro,
            asistente=self.otro_asistente,
            creado_por=self.organizador,
        )
        respuesta_crear = self.client.post(
            reverse("inscripcion-list"),
            {"evento": self.evento_futuro.pk, "asistente": self.otro_asistente.pk},
            format="json",
        )
        respuesta_editar = self.actualizar(
            self.inscripcion_futura, {"asistente": self.otro_asistente.pk}
        )

        for respuesta in (respuesta_crear, respuesta_editar):
            self.assertEqual(respuesta.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(
                respuesta.data,
                {"asistente": ["Este asistente ya se encuentra inscrito al evento."]},
            )
        self.inscripcion_futura.refresh_from_db()
        self.assertEqual(self.inscripcion_futura.asistente_id, self.asistente.pk)

    def test_rechaza_mover_una_inscripcion_a_un_evento_sin_cupos(self):
        destino = Evento.objects.create(
            nombre="Taller lleno", fecha=self.evento_futuro.fecha, lugar="Salón", cupo=1
        )
        Inscripcion.objects.create(evento=destino, asistente=self.otro_asistente)

        respuesta = self.actualizar(self.inscripcion_futura, {"evento": destino.pk})

        self.assertEqual(respuesta.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            respuesta.data,
            {"evento": ["No es posible inscribirse en el evento, ya no hay cupos"]},
        )
        self.inscripcion_futura.refresh_from_db()
        self.assertEqual(self.inscripcion_futura.evento_id, self.evento_futuro.pk)

    def test_solo_el_propietario_puede_cambiar_asistente_en_el_evento_futuro(self):
        self.evento_futuro.cupo = 1
        self.evento_futuro.save(update_fields=["cupo"])
        cambio = {"asistente": self.otro_asistente.pk}

        self.client.force_authenticate(user=self.organizador)
        respuesta_ajena = self.actualizar(self.inscripcion_futura, cambio)
        self.assertEqual(respuesta_ajena.status_code, status.HTTP_403_FORBIDDEN)
        self.inscripcion_futura.refresh_from_db()
        self.assertEqual(self.inscripcion_futura.asistente_id, self.asistente.pk)

        self.client.force_authenticate(user=self.propietario)
        respuesta_propia = self.actualizar(self.inscripcion_futura, cambio)
        self.assertEqual(respuesta_propia.status_code, status.HTTP_200_OK)
        self.inscripcion_futura.refresh_from_db()
        self.assertEqual(self.inscripcion_futura.asistente_id, self.otro_asistente.pk)
        self.assertEqual(self.inscripcion_futura.creado_por_id, self.propietario.pk)
