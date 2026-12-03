
from rest_framework import viewsets, filters
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from django.db.models import ProtectedError
from drf_spectacular.utils import extend_schema

from .authentication import FirebaseAuthentication
from .models import Evento, Asistente, Inscripcion
from .permissions import EsCreadorOConsulta
from .serializers import (
    EventoSerializer,
    AsistenteSerializer,
    InscripcionSerializer,
    InscritoSerializer,
)


class RegistroViewSet(viewsets.ModelViewSet):
    authentication_classes = [FirebaseAuthentication]
    permission_classes = [IsAuthenticatedOrReadOnly, EsCreadorOConsulta]

    def perform_create(self, serializer):
        serializer.save(creado_por=self.request.user)


class EventoViewSet(RegistroViewSet):
    queryset = Evento.objects.select_related(
        "creado_por"
    ).prefetch_related("inscripciones")

    serializer_class = EventoSerializer
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]

    filterset_fields = {
        "lugar": ["exact"],
        "fecha": ["date__gte", "date__lte"],
    }

    search_fields = ["nombre", "descripcion"]
    ordering_fields = ["fecha", "cupo"]
    ordering = ["fecha"]

    @extend_schema(responses=InscritoSerializer(many=True), filters=False)
    @action(detail=True)
    def inscritos(self, request, pk=None):
        evento = self.get_object()

        inscripciones = evento.inscripciones.select_related(
            "asistente"
        ).order_by("asistente__nombre", "pk")

        pagina = self.paginate_queryset(inscripciones)
        serializer = InscritoSerializer(pagina, many=True)

        return self.get_paginated_response(serializer.data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()

        try:
            self.perform_destroy(instance)
        except ProtectedError:
            return Response(
                {
                    "detail": "No puede eliminarse este evento porque ya tiene inscripciones"
                },
                status=409,
            )

        return Response(status=204)


class AsistenteViewSet(RegistroViewSet):
    queryset = Asistente.objects.all()
    serializer_class = AsistenteSerializer

    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]

    search_fields = ["nombre", "correo"]
    ordering = ["nombre", "correo"]
    filterset_fields = ["programa"]

    @action(
        detail=False,
        methods=["get", "patch"],
        url_path="mi-asistente",
    )
    def mi_asistente(self, request):
        asistente = Asistente.objects.filter(
            creado_por=request.user
        ).first()

        if not asistente:
            return Response(
                {
                    "detail": "No tienes un asistente asociado a tu usuario."
                },
                status=404,
            )

        if request.method == "PATCH":
            serializer = self.get_serializer(
                asistente,
                data=request.data,
                partial=True,
            )

            serializer.is_valid(raise_exception=True)
            serializer.save()

            return Response(serializer.data)

        serializer = self.get_serializer(asistente)

        return Response(serializer.data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()

        try:
            self.perform_destroy(instance)
        except ProtectedError:
            return Response(
                {
                    "detail": "No puede eliminarse este asistente porque ya tiene inscripciones a eventos"
                },
                status=409,
            )

        return Response(status=204)


class InscripcionViewSet(RegistroViewSet):
    queryset = Inscripcion.objects.select_related(
        "evento",
        "asistente",
    )

    serializer_class = InscripcionSerializer

    filter_backends = [
        DjangoFilterBackend,
        filters.OrderingFilter,
    ]

    filterset_fields = ["evento", "asistente", "asistio"]
    ordering = ["fecha_inscripcion"]

    @action(
        detail=True,
        methods=["post"],
        url_path="marcar-asistencia",
    )
    def marcar_asistencia(self, request, pk=None):
        inscripcion = self.get_object()

        if inscripcion.asistio:
            return Response(
                {
                    "asistio": "La asistencia ya se encuentra registrada"
                },
                status=400,
            )

        inscripcion.asistio = True
        inscripcion.save(update_fields=["asistio"])

        return Response(self.get_serializer(inscripcion).data)
