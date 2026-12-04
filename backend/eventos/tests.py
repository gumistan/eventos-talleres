from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import SESSION_KEY, get_user_model
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from .models import Inscripcion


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
                side_effect=lambda token, *, app: identidades[token],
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
