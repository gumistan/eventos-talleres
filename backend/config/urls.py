from django.contrib import admin
from django.urls import path, include
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from eventos.perfil import YoView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/yo/", YoView.as_view(), name="yo"),
    # Agrega aquí las rutas de tu app, por ejemplo:
    path("api/", include("eventos.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]
