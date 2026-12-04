from django.core.exceptions import ValidationError
from django.utils import timezone

from .models import Evento, Inscripcion, RESTRICCION_INSCRIPCION_UNICA


MENSAJE_INSCRIPCION_DUPLICADA = "Este asistente ya se encuentra inscrito al evento."


def bloquear_eventos(*ids):
    eventos = Evento.objects.filter(pk__in=ids).order_by("pk").select_for_update()
    return {evento.pk: evento for evento in eventos}


def bloquear_inscripcion(pk):
    return Inscripcion.objects.select_for_update().filter(pk=pk).first()


def bloquear_evento_de_inscripcion(evento_id, instancia):
    origen_id = instancia.evento_id if instancia is not None else evento_id
    evento = bloquear_eventos(origen_id, evento_id).get(evento_id)
    if evento is None:
        raise ValidationError({"evento": "El evento seleccionado ya no existe."})
    return evento


def validar_cupo_evento(evento, cupo):
    if cupo < evento.inscripciones.count():
        raise ValidationError("El cupo no puede ser menor que el número de personas inscritas.")


def validar_inscripcion(evento, asistente_id, instancia, *, validar_fecha=True):
    cambia_evento = instancia is None or evento.pk != instancia.evento_id
    cambia_asistente = instancia is None or asistente_id != instancia.asistente_id

    if validar_fecha and (cambia_evento or cambia_asistente) and evento.fecha < timezone.now():
        campo = "evento" if cambia_evento else "asistente"
        raise ValidationError({campo: "No es posible inscribirse, el evento ya pasó"})

    otras = evento.inscripciones.filter(asistente_id=asistente_id)
    if instancia is not None:
        otras = otras.exclude(pk=instancia.pk)
    if otras.exists():
        raise ValidationError({"asistente": MENSAJE_INSCRIPCION_DUPLICADA})

    if cambia_evento and evento.inscripciones.count() >= evento.cupo:
        raise ValidationError({
            "evento": "No es posible inscribirse en el evento, ya no hay cupos"
        })


def es_conflicto_de_unicidad(error):
    causa = error.__cause__
    restriccion = getattr(getattr(causa, "diag", None), "constraint_name", None)
    if restriccion == RESTRICCION_INSCRIPCION_UNICA:
        return True

    tabla = Inscripcion._meta.db_table
    return (
        getattr(causa, "sqlite_errorname", None) == "SQLITE_CONSTRAINT_UNIQUE"
        and str(causa) == f"UNIQUE constraint failed: {tabla}.evento_id, {tabla}.asistente_id"
    )
