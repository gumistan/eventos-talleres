from django import forms
from django.contrib import admin
from django.core.exceptions import ValidationError

from .inscripciones import (
    bloquear_evento_de_inscripcion,
    bloquear_eventos,
    bloquear_inscripcion,
    validar_cupo_evento,
    validar_inscripcion,
)
from .models import Evento, Asistente, Inscripcion


class EventoAdminForm(forms.ModelForm):
    class Meta:
        model = Evento
        fields = "__all__"

    def clean_cupo(self):
        cupo = self.cleaned_data["cupo"]
        if cupo < 1:
            raise ValidationError("El cupo debe ser al menos 1")

        if self.instance.pk is not None:
            # Django mantiene abierta la transacción del formulario hasta guardar.
            evento = bloquear_eventos(self.instance.pk).get(self.instance.pk)
            if evento is None:
                raise ValidationError("El evento ya no existe.")
            validar_cupo_evento(evento, cupo)
        return cupo


class InscripcionAdminForm(forms.ModelForm):
    class Meta:
        model = Inscripcion
        fields = "__all__"

    def clean(self):
        datos = super().clean()
        if "evento" in datos and "asistente" in datos:
            instancia = None
            if self.instance.pk is not None:
                instancia = bloquear_inscripcion(self.instance.pk)
                if instancia is None:
                    raise ValidationError("La inscripción ya no existe.")

            evento = bloquear_evento_de_inscripcion(datos["evento"].pk, instancia)
            validar_inscripcion(evento, datos["asistente"].pk, instancia)
        return datos


class RegistroAdmin(admin.ModelAdmin):
    readonly_fields = ("creado_por",)

    def save_model(self, request, obj, form, change):
        if not change:
            obj.creado_por = request.user
        super().save_model(request, obj, form, change)


@admin.register(Evento)
class EventoAdmin(RegistroAdmin):
    form = EventoAdminForm
    list_display = ("nombre", "descripcion", "fecha", "lugar", "cupo")
    search_fields = ("nombre", "descripcion")
    ordering = ("fecha",)
    list_filter = ("fecha", "lugar")

@admin.register(Asistente)
class AsistenteAdmin(RegistroAdmin):
    list_display = ("nombre", "correo", "programa")
    search_fields = ("nombre", "correo")
    ordering = ("correo",)
    list_filter = ("programa",)

@admin.register(Inscripcion)
class InscripcionAdmin(RegistroAdmin):
    form = InscripcionAdminForm
    readonly_fields = RegistroAdmin.readonly_fields + ("asistio",)
    list_display = ("evento__nombre", "asistente__correo", "fecha_inscripcion", "asistio")
    ordering = ("fecha_inscripcion",)
    search_fields = ("asistente__nombre", "asistente__correo", "evento__nombre")
    list_filter = ("evento__nombre", "asistio")
    list_select_related = ("evento", "asistente")

    def save_model(self, request, obj, form, change):
        if change:
            # El formulario puede haberse cargado antes de que la API marcara la asistencia.
            obj.save(update_fields=("evento", "asistente"))
        else:
            super().save_model(request, obj, form, change)
