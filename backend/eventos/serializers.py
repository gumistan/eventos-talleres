
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from .inscripciones import (
    MENSAJE_INSCRIPCION_DUPLICADA,
    bloquear_evento_de_inscripcion,
    bloquear_eventos,
    bloquear_inscripcion,
    es_conflicto_de_unicidad,
    validar_cupo_evento,
    validar_inscripcion,
)
from .models import Evento, Asistente, Inscripcion


class EventoSerializer(serializers.ModelSerializer):
    cupos_disponibles = serializers.SerializerMethodField()
    creado_por = serializers.IntegerField(source="creado_por_id", read_only=True, allow_null=True)
    creado_por_nombre = serializers.SerializerMethodField()
    es_creador = serializers.SerializerMethodField()

    class Meta:
        model = Evento
        fields = [
            "id",
            "nombre",
            "descripcion",
            "fecha",
            "lugar",
            "cupo",
            "cupos_disponibles",
            "creado_por",
            "creado_por_nombre",
            "es_creador",
        ]

    def get_creado_por_nombre(self, obj) -> str | None:
        if obj.creado_por_id is None:
            return None
        return obj.creado_por.get_full_name() or obj.creado_por.get_username()

    def get_cupos_disponibles(self, obj) -> int:
        return obj.cupo - obj.inscripciones.count()

    def get_es_creador(self, obj) -> bool:
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return False
        return obj.creado_por_id == request.user.pk

    def validate_cupo(self, valor):
        if valor < 1:
            raise serializers.ValidationError(
                "El cupo debe ser al menos 1"
            )

        if self.instance is not None:
            validar_cupo_evento(self.instance, valor)

        return valor

    def update(self, instance, validated_data):
        with transaction.atomic():
            evento = bloquear_eventos(instance.pk).get(instance.pk)
            if evento is None:
                raise NotFound("El evento ya no existe.")

            if "cupo" in validated_data:
                try:
                    validar_cupo_evento(evento, validated_data["cupo"])
                except DjangoValidationError as error:
                    raise serializers.ValidationError({"cupo": error.messages}) from error

            return super().update(evento, validated_data)


class AsistenteSerializer(serializers.ModelSerializer):
    creado_por = serializers.IntegerField(source="creado_por_id", read_only=True, allow_null=True)

    class Meta:
        model = Asistente
        fields = ["id", "nombre", "correo", "programa", "creado_por"]


class InscritoSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source="asistente_id", read_only=True)
    nombre = serializers.CharField(source="asistente.nombre", read_only=True)
    correo = serializers.EmailField(source="asistente.correo", read_only=True)
    programa = serializers.CharField(source="asistente.programa", read_only=True)
    creado_por = serializers.IntegerField(
        source="asistente.creado_por_id",
        read_only=True,
        allow_null=True,
    )
    inscripcion_id = serializers.IntegerField(source="pk", read_only=True)
    inscripcion_creado_por = serializers.IntegerField(
        source="creado_por_id",
        read_only=True,
        allow_null=True,
    )
    es_creador = serializers.SerializerMethodField()

    class Meta:
        model = Inscripcion
        fields = [
            "id",
            "nombre",
            "correo",
            "programa",
            "creado_por",
            "inscripcion_id",
            "asistio",
            "inscripcion_creado_por",
            "es_creador",
        ]
        read_only_fields = ["asistio"]

    def get_es_creador(self, obj) -> bool:
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return False
        return obj.creado_por_id == request.user.pk


class InscripcionSerializer(serializers.ModelSerializer):
    evento_nombre = serializers.CharField(
        source="evento.nombre",
        read_only=True,
    )
    asistente_nombre = serializers.CharField(
        source="asistente.nombre",
        read_only=True,
    )

    class Meta:
        model = Inscripcion
        fields = [
            "id",
            "evento",
            "evento_nombre",
            "asistente",
            "asistente_nombre",
            "fecha_inscripcion",
            "asistio",
            "creado_por",
        ]
        read_only_fields = [
            "fecha_inscripcion",
            "asistio",
            "creado_por",
        ]
        # La validación propia asocia los duplicados al campo asistente.
        validators = []

    def validate(self, datos):
        instancia = self.instance
        evento = datos.get("evento", instancia and instancia.evento)
        asistente = datos.get("asistente", instancia and instancia.asistente)
        validar_inscripcion(evento, asistente.pk, instancia)
        return datos

    def create(self, validated_data):
        return self._guardar_con_bloqueo(validated_data)

    def update(self, instance, validated_data):
        return self._guardar_con_bloqueo(validated_data, instance)

    def _guardar_con_bloqueo(self, datos, instancia=None):
        try:
            with transaction.atomic():
                if instancia is not None:
                    instancia = bloquear_inscripcion(instancia.pk)
                    if instancia is None:
                        raise NotFound("La inscripción ya no existe.")

                evento_id = datos["evento"].pk if "evento" in datos else instancia.evento_id
                asistente_id = datos["asistente"].pk if "asistente" in datos else instancia.asistente_id
                evento = bloquear_evento_de_inscripcion(evento_id, instancia)
                validar_inscripcion(evento, asistente_id, instancia)

                if "evento" in datos:
                    datos["evento"] = evento
                if instancia is None:
                    return super().create(datos)
                return super().update(instancia, datos)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.message_dict) from error
        except IntegrityError as error:
            if es_conflicto_de_unicidad(error):
                raise serializers.ValidationError({
                    "asistente": [MENSAJE_INSCRIPCION_DUPLICADA]
                }) from error
            raise
