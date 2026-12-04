
from rest_framework import serializers
from .models import Evento, Asistente, Inscripcion
from django.utils import timezone


class EventoSerializer(serializers.ModelSerializer):
    cupos_disponibles = serializers.SerializerMethodField()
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
        read_only_fields = ["creado_por", "es_creador"]

    def get_creado_por_nombre(self, obj):
        if obj.creado_por_id is None:
            return None
        return obj.creado_por.get_full_name() or obj.creado_por.get_username()

    def get_cupos_disponibles(self, obj):
        return obj.cupo - obj.inscripciones.count()

    def get_es_creador(self, obj):
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return False
        return obj.creado_por_id == request.user.pk

    def validate_cupo(self, valor):
        if valor < 1:
            raise serializers.ValidationError(
                "El cupo debe ser al menos 1"
            )

        if self.instance is not None and valor < self.instance.inscripciones.count():
            raise serializers.ValidationError(
                "El cupo no puede ser menor que el número de personas inscritas."
            )

        return valor


class AsistenteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Asistente
        fields = ["id", "nombre", "correo", "programa", "creado_por"]
        read_only_fields = ["creado_por"]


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

    def validate(self, datos):
        instancia = self.instance
        evento = datos.get("evento", instancia and instancia.evento)
        asistente = datos.get("asistente", instancia and instancia.asistente)
        cambia_evento = instancia is None or evento.pk != instancia.evento_id
        cambia_asistente = instancia is None or asistente.pk != instancia.asistente_id

        if (cambia_evento or cambia_asistente) and evento.fecha < timezone.now():
            campo = "evento" if cambia_evento else "asistente"
            raise serializers.ValidationError({
                campo: "No es posible inscribirse, el evento ya pasó"
            })

        if cambia_evento and evento.inscripciones.count() >= evento.cupo:
            raise serializers.ValidationError({
                "evento": "No es posible inscribirse en el evento, ya no hay cupos"
            })

        otros = Inscripcion.objects.filter(
            evento=evento,
            asistente=asistente,
        )

        if instancia is not None:
            otros = otros.exclude(pk=instancia.pk)

        if otros.exists():
            raise serializers.ValidationError({
                "asistente": "Este asistente ya se encuentra inscrito al evento."
            })

        return datos
