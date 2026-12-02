from rest_framework.permissions import SAFE_METHODS, BasePermission


class EsCreadorOConsulta(BasePermission):
    message = "Solo quien creó este registro puede modificarlo."

    def has_object_permission(self, request, view, obj):
        return request.method in SAFE_METHODS or obj.creado_por_id == request.user.pk
