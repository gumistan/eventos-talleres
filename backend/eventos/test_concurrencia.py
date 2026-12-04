from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.db import connection, connections
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.serializers import BaseSerializer
from rest_framework.test import APIClient, APITestCase

from .inscripciones import bloquear_inscripcion
from .models import Asistente, Evento, Inscripcion
from .serializers import EventoSerializer


class UnicidadInscripcionTests(APITestCase):
    def test_conflicto_de_unicidad_de_la_base_se_devuelve_en_asistente(self):
        usuario = get_user_model().objects.create_user(username="inscriptor")
        self.client.force_authenticate(user=usuario)
        evento = Evento.objects.create(
            nombre="Taller", fecha=timezone.now() + timedelta(days=1), lugar="Salón", cupo=2
        )
        asistente = Asistente.objects.create(
            nombre="Persona", correo="persona@example.com", programa="Ingeniería"
        )
        Inscripcion.objects.create(evento=evento, asistente=asistente, creado_por=usuario)

        # Fuerza el conflicto a llegar a la restricción de la base de datos.
        with patch("eventos.serializers.validar_inscripcion"):
            respuesta = self.client.post(
                reverse("inscripcion-list"),
                {"evento": evento.pk, "asistente": asistente.pk},
                format="json",
            )

        self.assertEqual(respuesta.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            respuesta.data,
            {"asistente": ["Este asistente ya se encuentra inscrito al evento."]},
        )
        self.assertEqual(evento.inscripciones.count(), 1)


class MigracionUnicidadInscripcionTests(TransactionTestCase):
    def test_migracion_identifica_duplicados_y_conserva_las_filas(self):
        anterior = ("eventos", "0002_asistente_creado_por_evento_creado_por_and_more")
        actual = ("eventos", "0003_inscripcion_evento_asistente_unicos")
        estado = MigrationExecutor(connection).migrate([anterior])
        self.addCleanup(lambda: MigrationExecutor(connection).migrate([actual]))

        inscripcion = estado.apps.get_model("eventos", "Inscripcion")
        evento = estado.apps.get_model("eventos", "Evento").objects.create(
            nombre="Evento", fecha=timezone.now(), lugar="Salón", cupo=5
        )
        asistente = estado.apps.get_model("eventos", "Asistente").objects.create(
            nombre="Persona", correo="persona@example.com", programa="Ingeniería"
        )
        original = inscripcion.objects.create(evento=evento, asistente=asistente)
        repetida = inscripcion.objects.create(evento=evento, asistente=asistente)
        self.addCleanup(inscripcion.objects.filter(pk=repetida.pk).delete)

        with self.assertRaises(RuntimeError) as error:
            MigrationExecutor(connection).migrate([actual])

        self.assertIn(
            f"evento {evento.pk}, asistente {asistente.pk}, "
            f"inscripciones {original.pk}, {repetida.pk}",
            str(error.exception),
        )
        self.assertEqual(inscripcion.objects.filter(evento=evento, asistente=asistente).count(), 2)


@override_settings(STORAGES={
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
})
class CupoInscripcionesAdminTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.usuario = get_user_model().objects.create_superuser(username="admin")
        cls.creador = get_user_model().objects.create_user(username="creador")
        fecha = timezone.now() + timedelta(days=1)
        cls.evento = Evento.objects.create(nombre="Taller lleno", fecha=fecha, lugar="Salón", cupo=2)
        cls.origen = Evento.objects.create(nombre="Otro taller", fecha=fecha, lugar="Salón", cupo=2)
        cls.pasado = Evento.objects.create(
            nombre="Taller pasado", fecha=fecha - timedelta(days=2), lugar="Salón", cupo=1
        )
        cls.asistentes = [
            Asistente.objects.create(
                nombre=f"Persona {n}", correo=f"p{n}@example.com", programa="Ingeniería"
            )
            for n in range(3)
        ]
        for asistente in cls.asistentes[:2]:
            Inscripcion.objects.create(evento=cls.evento, asistente=asistente)
        cls.inscripcion = Inscripcion.objects.create(evento=cls.origen, asistente=cls.asistentes[2])
        cls.historica = Inscripcion.objects.create(
            evento=cls.pasado, asistente=cls.asistentes[0], creado_por=cls.creador, asistio=True
        )

    def setUp(self):
        self.client.force_login(self.usuario)

    def test_admin_exige_cupo_minimo_al_crear_y_editar_evento(self):
        datos = {
            "nombre": "Taller nuevo",
            "lugar": self.origen.lugar,
            "fecha_0": self.origen.fecha.date().isoformat(),
            "fecha_1": "12:00",
            "cupo": 0,
            "creado_por": self.creador.pk,
        }
        alta = reverse("admin:eventos_evento_add")
        cambio = reverse("admin:eventos_evento_change", args=[self.origen.pk])

        for ruta in (alta, cambio):
            with self.subTest(ruta=ruta):
                respuesta = self.client.post(ruta, datos)
                self.assertEqual(
                    respuesta.context["adminform"].form.errors["cupo"],
                    ["El cupo debe ser al menos 1"],
                )

        self.assertFalse(Evento.objects.filter(nombre=datos["nombre"]).exists())
        self.origen.refresh_from_db()
        self.assertEqual(self.origen.cupo, 2)

        respuesta = self.client.post(alta, {**datos, "cupo": 1})
        self.assertEqual(respuesta.status_code, 302)
        evento = Evento.objects.get(nombre=datos["nombre"])
        self.assertEqual(evento.cupo, 1)
        self.assertEqual(evento.creado_por_id, self.usuario.pk)

    def test_admin_rechaza_reducir_el_cupo_por_debajo_de_los_inscritos(self):
        respuesta = self.client.post(
            reverse("admin:eventos_evento_change", args=[self.evento.pk]),
            {
                "nombre": self.evento.nombre,
                "lugar": self.evento.lugar,
                "fecha_0": self.evento.fecha.date().isoformat(),
                "fecha_1": "12:00",
                "cupo": 1,
            },
        )

        self.assertEqual(
            respuesta.context["adminform"].form.errors["cupo"],
            ["El cupo no puede ser menor que el número de personas inscritas."],
        )
        self.evento.refresh_from_db()
        self.assertEqual(self.evento.cupo, 2)

    def test_admin_rechaza_altas_y_movimientos_a_eventos_llenos(self):
        datos = {"evento": self.evento.pk, "asistente": self.asistentes[2].pk}
        rutas = (
            reverse("admin:eventos_inscripcion_add"),
            reverse("admin:eventos_inscripcion_change", args=[self.inscripcion.pk]),
        )
        for ruta in rutas:
            with self.subTest(ruta=ruta):
                respuesta = self.client.post(ruta, datos)

                self.assertEqual(
                    respuesta.context["adminform"].form.errors["evento"],
                    ["No es posible inscribirse en el evento, ya no hay cupos"],
                )

        self.assertEqual(self.evento.inscripciones.count(), 2)
        self.inscripcion.refresh_from_db()
        self.assertEqual(self.inscripcion.evento_id, self.origen.pk)

    def test_admin_rechaza_inscripciones_duplicadas_en_asistente(self):
        respuesta = self.client.post(
            reverse("admin:eventos_inscripcion_add"),
            {"evento": self.evento.pk, "asistente": self.asistentes[0].pk},
        )

        self.assertEqual(
            respuesta.context["adminform"].form.errors["asistente"],
            ["Este asistente ya se encuentra inscrito al evento."],
        )
        self.assertEqual(self.evento.inscripciones.count(), 2)

    def test_admin_rechaza_nuevas_combinaciones_en_eventos_pasados(self):
        cambio_historico = reverse("admin:eventos_inscripcion_change", args=[self.historica.pk])
        cambio_futuro = reverse("admin:eventos_inscripcion_change", args=[self.inscripcion.pk])
        casos = (
            (reverse("admin:eventos_inscripcion_add"), self.asistentes[1], "evento"),
            (cambio_futuro, self.inscripcion.asistente, "evento"),
            (cambio_historico, self.asistentes[1], "asistente"),
        )
        for ruta, asistente, campo in casos:
            with self.subTest(ruta=ruta):
                respuesta = self.client.post(
                    ruta, {"evento": self.pasado.pk, "asistente": asistente.pk}
                )
                self.assertEqual(
                    respuesta.context["adminform"].form.errors[campo],
                    ["No es posible inscribirse, el evento ya pasó"],
                )

        self.assertEqual(self.pasado.inscripciones.count(), 1)
        self.historica.refresh_from_db()
        self.inscripcion.refresh_from_db()
        self.assertEqual(self.historica.asistente_id, self.asistentes[0].pk)
        self.assertEqual(self.inscripcion.evento_id, self.origen.pk)

    def test_admin_permite_consultar_y_guardar_la_inscripcion_historica(self):
        ruta = reverse("admin:eventos_inscripcion_change", args=[self.historica.pk])
        pagina = self.client.get(ruta)
        self.assertEqual(pagina.status_code, 200)
        self.assertIn("asistio", pagina.context["adminform"].readonly_fields)
        self.assertIn("creado_por", pagina.context["adminform"].readonly_fields)

        respuesta = self.client.post(ruta, {
            "evento": self.pasado.pk,
            "asistente": self.historica.asistente_id,
            "asistio": "False",
            "creado_por": self.usuario.pk,
        })

        self.assertEqual(respuesta.status_code, 302)
        self.historica.refresh_from_db()
        self.assertTrue(self.historica.asistio)
        self.assertEqual(self.historica.creado_por_id, self.creador.pk)

    def test_admin_crea_inscripcion_con_creador_de_la_sesion_y_asistencia_pendiente(self):
        respuesta = self.client.post(reverse("admin:eventos_inscripcion_add"), {
            "evento": self.origen.pk,
            "asistente": self.asistentes[1].pk,
            "asistio": "on",
            "creado_por": self.creador.pk,
        })

        self.assertEqual(respuesta.status_code, 302)
        creada = self.origen.inscripciones.get(asistente=self.asistentes[1])
        self.assertFalse(creada.asistio)
        self.assertEqual(creada.creado_por_id, self.usuario.pk)

    def test_personal_con_permiso_puede_mover_inscripcion_ajena_a_evento_futuro(self):
        personal = get_user_model().objects.create_user(username="personal", is_staff=True)
        permiso = Permission.objects.get(
            content_type__app_label="eventos", codename="change_inscripcion"
        )
        personal.user_permissions.add(permiso)
        self.client.force_login(personal)

        respuesta = self.client.post(
            reverse("admin:eventos_inscripcion_change", args=[self.historica.pk]),
            {"evento": self.origen.pk, "asistente": self.historica.asistente_id},
        )

        self.assertEqual(respuesta.status_code, 302)
        self.historica.refresh_from_db()
        self.assertEqual(self.historica.evento_id, self.origen.pk)
        self.assertEqual(self.historica.creado_por_id, self.creador.pk)
        self.assertTrue(self.historica.asistio)

    def test_admin_conserva_asistencia_marcada_despues_de_cargar_el_registro(self):
        def registrar_asistencia_antes_del_bloqueo(pk):
            Inscripcion.objects.filter(pk=pk).update(asistio=True)
            return bloquear_inscripcion(pk)

        with patch(
            "eventos.admin.bloquear_inscripcion",
            side_effect=registrar_asistencia_antes_del_bloqueo,
        ):
            respuesta = self.client.post(
                reverse("admin:eventos_inscripcion_change", args=[self.inscripcion.pk]),
                {"evento": self.origen.pk, "asistente": self.asistentes[1].pk},
            )

        self.assertEqual(respuesta.status_code, 302)
        self.inscripcion.refresh_from_db()
        self.assertTrue(self.inscripcion.asistio)
        self.assertEqual(self.inscripcion.asistente_id, self.asistentes[1].pk)


@skipUnlessDBFeature("has_select_for_update")
class ConcurrenciaInscripcionTests(TransactionTestCase):
    def setUp(self):
        self.usuario = get_user_model().objects.create_user(username="inscriptor")
        self.asistentes = [
            Asistente.objects.create(
                nombre=f"Persona {n}", correo=f"p{n}@example.com", programa="Ingeniería"
            )
            for n in range(2)
        ]
        self.lista = reverse("inscripcion-list")

    def crear_evento(self, cupo):
        return Evento.objects.create(
            nombre="Taller",
            fecha=timezone.now() + timedelta(days=1),
            lugar="Salón",
            cupo=cupo,
            creado_por=self.usuario,
        )

    def crear_inscripcion(self, evento, asistente):
        return Inscripcion.objects.create(
            evento=evento, asistente=asistente, creado_por=self.usuario
        )

    def solicitudes_simultaneas(self, *solicitudes):
        barrera = Barrier(len(solicitudes), timeout=10)
        guardar_original = BaseSerializer.save

        def guardar(serializer, **kwargs):
            # Las dos peticiones ya pasaron la validación previa al bloqueo.
            barrera.wait()
            return guardar_original(serializer, **kwargs)

        def ejecutar(metodo, url, datos):
            try:
                cliente = APIClient()
                cliente.force_authenticate(user=self.usuario)
                return getattr(cliente, metodo)(url, datos, format="json")
            finally:
                connections.close_all()

        with patch.object(BaseSerializer, "save", guardar), ThreadPoolExecutor(max_workers=2) as pool:
            trabajos = [pool.submit(ejecutar, *solicitud) for solicitud in solicitudes]
            return [trabajo.result(timeout=15) for trabajo in trabajos]

    def test_dos_altas_al_ultimo_cupo_dejan_una_inscripcion(self):
        evento = self.crear_evento(cupo=1)
        respuestas = self.solicitudes_simultaneas(*(
            ("post", self.lista, {"evento": evento.pk, "asistente": asistente.pk})
            for asistente in self.asistentes
        ))

        creada, rechazada = sorted(respuestas, key=lambda respuesta: respuesta.status_code)
        self.assertEqual(creada.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rechazada.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            rechazada.data, {"evento": ["No es posible inscribirse en el evento, ya no hay cupos"]}
        )
        self.assertEqual(evento.inscripciones.count(), 1)

    def test_dos_altas_de_la_misma_pareja_devuelven_un_error_en_asistente(self):
        evento = self.crear_evento(cupo=1)
        datos = {"evento": evento.pk, "asistente": self.asistentes[0].pk}
        respuestas = self.solicitudes_simultaneas(
            ("post", self.lista, datos),
            ("post", self.lista, datos),
        )

        creada, rechazada = sorted(respuestas, key=lambda respuesta: respuesta.status_code)
        self.assertEqual(creada.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rechazada.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            rechazada.data, {"asistente": ["Este asistente ya se encuentra inscrito al evento."]}
        )
        self.assertEqual(evento.inscripciones.count(), 1)

    def test_dos_movimientos_al_ultimo_cupo_dejan_un_solo_ingreso(self):
        origen = self.crear_evento(cupo=2)
        destino = self.crear_evento(cupo=1)
        inscripciones = [
            self.crear_inscripcion(origen, asistente) for asistente in self.asistentes
        ]
        respuestas = self.solicitudes_simultaneas(*(
            ("patch", reverse("inscripcion-detail", args=[inscripcion.pk]), {"evento": destino.pk})
            for inscripcion in inscripciones
        ))

        movida, rechazada = sorted(respuestas, key=lambda respuesta: respuesta.status_code)
        self.assertEqual(movida.status_code, status.HTTP_200_OK)
        self.assertEqual(rechazada.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("evento", rechazada.data)
        self.assertEqual(destino.inscripciones.count(), 1)
        self.assertEqual(origen.inscripciones.count(), 1)

    def test_reduccion_concurrente_con_un_alta_no_deja_el_cupo_por_debajo_del_total(self):
        evento = self.crear_evento(cupo=2)
        self.crear_inscripcion(evento, self.asistentes[0])
        alta, reduccion = self.solicitudes_simultaneas(
            ("post", self.lista, {"evento": evento.pk, "asistente": self.asistentes[1].pk}),
            ("patch", reverse("evento-detail", args=[evento.pk]), {"cupo": 1}),
        )

        evento.refresh_from_db()
        if alta.status_code == status.HTTP_201_CREATED:
            self.assertEqual(reduccion.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("cupo", reduccion.data)
            self.assertEqual((evento.cupo, evento.inscripciones.count()), (2, 2))
        else:
            self.assertEqual(alta.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("evento", alta.data)
            self.assertEqual(reduccion.status_code, status.HTTP_200_OK)
            self.assertEqual((evento.cupo, evento.inscripciones.count()), (1, 1))

    def test_movimientos_cruzados_en_eventos_con_cupo_terminan_correctamente(self):
        a, b = self.crear_evento(cupo=2), self.crear_evento(cupo=2)
        inscripcion_a = self.crear_inscripcion(a, self.asistentes[0])
        inscripcion_b = self.crear_inscripcion(b, self.asistentes[1])
        respuestas = self.solicitudes_simultaneas(
            ("patch", reverse("inscripcion-detail", args=[inscripcion_a.pk]), {"evento": b.pk}),
            ("patch", reverse("inscripcion-detail", args=[inscripcion_b.pk]), {"evento": a.pk}),
        )

        self.assertEqual([respuesta.status_code for respuesta in respuestas], [status.HTTP_200_OK] * 2)
        inscripcion_a.refresh_from_db()
        inscripcion_b.refresh_from_db()
        self.assertEqual((inscripcion_a.evento_id, inscripcion_b.evento_id), (b.pk, a.pk))

    def test_reduccion_revalida_cupo_si_hubo_un_alta_despues_de_validar(self):
        evento = self.crear_evento(cupo=2)
        self.crear_inscripcion(evento, self.asistentes[0])
        serializer = EventoSerializer(evento, data={"cupo": 1}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.crear_inscripcion(evento, self.asistentes[1])

        with self.assertRaises(ValidationError) as error:
            serializer.save()

        self.assertEqual(
            error.exception.detail,
            {"cupo": ["El cupo no puede ser menor que el número de personas inscritas."]},
        )
        evento.refresh_from_db()
        self.assertEqual((evento.cupo, evento.inscripciones.count()), (2, 2))
