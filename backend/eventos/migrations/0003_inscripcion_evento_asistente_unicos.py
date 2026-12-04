from django.db import migrations, models


def comprobar_duplicados(apps, schema_editor):
    inscripcion = apps.get_model("eventos", "Inscripcion")
    conexion = schema_editor.connection
    if conexion.vendor == "postgresql":
        tabla = schema_editor.quote_name(inscripcion._meta.db_table)
        with conexion.cursor() as cursor:
            cursor.execute(f"LOCK TABLE {tabla} IN ACCESS EXCLUSIVE MODE")

    inscripciones = inscripcion.objects.using(conexion.alias)
    parejas = (
        inscripciones.values("evento_id", "asistente_id")
        .annotate(total=models.Count("pk"))
        .filter(total__gt=1)
        .order_by("evento_id", "asistente_id")
    )
    duplicados = []
    for pareja in parejas:
        ids = inscripciones.filter(
            evento_id=pareja["evento_id"], asistente_id=pareja["asistente_id"]
        ).order_by("pk").values_list("pk", flat=True)
        duplicados.append(
            f"evento {pareja['evento_id']}, asistente {pareja['asistente_id']}, "
            f"inscripciones {', '.join(map(str, ids))}"
        )

    if duplicados:
        raise RuntimeError(
            "Resuelve estas inscripciones duplicadas antes de aplicar la restricción:\n"
            + "\n".join(duplicados)
        )


class Migration(migrations.Migration):
    dependencies = [
        ("eventos", "0002_asistente_creado_por_evento_creado_por_and_more"),
    ]

    operations = [
        migrations.RunPython(comprobar_duplicados, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="inscripcion",
            constraint=models.UniqueConstraint(
                fields=("evento", "asistente"),
                name="inscripcion_evento_asistente_unicos",
            ),
        ),
    ]
