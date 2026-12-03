
from rest_framework import viewsets, filters, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from django_filters.rest_framework import DjangoFilterBackend
from django.db.models import ProtectedError
from django.shortcuts import get_object_or_404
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

        if not request.user.is_authenticated:
            raise PermissionDenied(
                "Debes iniciar sesión para consultar los inscritos."
            )

        if evento.creado_por_id != request.user.pk:
            raise PermissionDenied(
                "Solo el creador del evento puede consultar sus inscritos."
            )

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
        permission_classes=[IsAuthenticated],
    )
    def mi_asistente(self, request):
        asistente = Asistente.objects.filter(
            creado_por=request.user,
            correo__iexact=request.user.email,
        ).first()

        if not asistente:
            return Response(
                {
                    "detail": "Aún no tienes un perfil de asistente con el correo de tu cuenta de Google."
                },
                status=404,
            )

        if request.method == "PATCH":
            if request.data.get("correo", asistente.correo) != asistente.correo:
                raise ValidationError({"correo": "El correo del perfil está asociado a tu cuenta de Google."})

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
        inscripcion = get_object_or_404(
            self.get_queryset(),
            pk=pk,
        )

        if (
            inscripcion.evento.creado_por_id
            != request.user.pk
        ):
            raise PermissionDenied(
                "Solo el creador del evento puede marcar la asistencia."
            )

        if inscripcion.asistio:
            return Response(
                {
                    "asistio": "La asistencia ya se encuentra registrada"
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        inscripcion.asistio = True
        inscripcion.save(update_fields=["asistio"])

        return Response(self.get_serializer(inscripcion).data)
