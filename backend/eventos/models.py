from django.conf import settings
from django.db import models


RESTRICCION_INSCRIPCION_UNICA = "inscripcion_evento_asistente_unicos"


class RegistroConCreador(models.Model):
    creado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )

    class Meta:
        abstract = True


class Evento(RegistroConCreador):
    nombre = models.CharField(max_length=120)
    descripcion = models.TextField(blank=True)
    fecha = models.DateTimeField()
    lugar = models.CharField(max_length=120)
    cupo = models.PositiveIntegerField()

    def __str__(self):
        return f"{self.nombre} - {self.fecha}"

class Asistente(RegistroConCreador):
    nombre = models.CharField(max_length=120)
    correo = models.EmailField(unique=True)
    programa = models.CharField(max_length=120)

    def __str__(self):
        return self.correo

class Inscripcion(RegistroConCreador):
    evento = models.ForeignKey(Evento, on_delete=models.PROTECT, related_name="inscripciones")
    asistente = models.ForeignKey(Asistente, on_delete=models.PROTECT, related_name="inscripciones")
    fecha_inscripcion = models.DateTimeField(auto_now_add=True)
    asistio = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("evento", "asistente"),
                name=RESTRICCION_INSCRIPCION_UNICA,
            ),
        ]

    def __str__(self):
        return f"{self.evento.nombre} - {self.asistente.nombre} - {self.fecha_inscripcion}"
