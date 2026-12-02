from rest_framework import serializers
from .models import Evento, Asistente, Inscripcion
from django.utils import timezone

class EventoSerializer(serializers.ModelSerializer):
    cupos_disponibles = serializers.SerializerMethodField()

    class Meta:
        model = Evento
        fields = ["id", "nombre", "descripcion", "fecha", "lugar", "cupo", "cupos_disponibles"]

    def get_cupos_disponibles(self, obj) -> int:
        return obj.cupo - len(obj.inscripciones.all())
        
    def validate_cupo(self, valor):
        if valor < 1:
            raise serializers.ValidationError("El cupo debe ser al menos 1")
        if self.instance is not None and valor < self.instance.inscripciones.count():
            raise serializers.ValidationError(
                "El cupo no puede ser menor que el número de personas inscritas."
            )
        return valor

class AsistenteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Asistente
        fields = ["id", "nombre", "correo", "programa"]

class InscripcionSerializer(serializers.ModelSerializer):
    evento_nombre = serializers.CharField(source="evento.nombre", read_only=True)
    asistente_nombre = serializers.CharField(source="asistente.nombre", read_only=True)

    class Meta:
        model = Inscripcion
        fields = ["id", "evento", "evento_nombre", "asistente", "asistente_nombre", "fecha_inscripcion", "asistio"]
        read_only_fields = ["fecha_inscripcion", "asistio"]

    def validate_evento(self, valor):
        fecha = valor.fecha
        cupo = valor.cupo 

        if self.instance is None or self.instance.evento != valor:
            if fecha < timezone.now():
                raise serializers.ValidationError("No es posible inscribirse, el evento ya pasó")

            if cupo <= valor.inscripciones.count():
                raise serializers.ValidationError("No es posible inscribirse en el evento, ya no hay cupos")
    
        return valor

    def validate(self, datos):
        p = self.instance
        inscripcion_evento = datos.get("evento", p and p.evento)
        inscripcion_asistente = datos.get("asistente", p and p.asistente)
        otros = Inscripcion.objects.filter(evento=inscripcion_evento, asistente=inscripcion_asistente)
        if p:
            otros = otros.exclude(pk=self.instance.pk)
        if otros.exists():
            raise serializers.ValidationError({"asistente": "Este asistente ya se encuentra inscrito al evento."})
        
        return datos
