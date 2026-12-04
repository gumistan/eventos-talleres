#!/usr/bin/env bash
# Render ejecuta este archivo en cada despliegue (Build Command: bash build.sh)
set -o errexit

python -m pip install -r requirements.txt
python manage.py collectstatic --no-input
python manage.py migrate

# Crea el superusuario la primera vez y conserva un administrador ya configurado.
if [ -n "${DJANGO_SUPERUSER_USERNAME:-}" ]; then
  python manage.py shell --no-imports --command '
import os

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command

modelo = get_user_model()
nombre = os.environ["DJANGO_SUPERUSER_USERNAME"]
usuario = modelo.objects.filter(**{modelo.USERNAME_FIELD: nombre}).first()

if usuario is None:
    if not os.environ.get("DJANGO_SUPERUSER_PASSWORD"):
        raise CommandError("Define DJANGO_SUPERUSER_PASSWORD para crear el administrador.")
    call_command("createsuperuser", interactive=False)
elif not (
    usuario.is_active and usuario.is_staff and usuario.is_superuser
    and usuario.has_usable_password()
):
    raise CommandError("DJANGO_SUPERUSER_USERNAME debe corresponder a un administrador activo con contraseña.")
'
fi
