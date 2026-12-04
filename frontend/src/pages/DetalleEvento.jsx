
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { apiFetch } from "../services/api";

function DetalleEvento() {
  const { id } = useParams();
  const { search } = useLocation();

  const [evento, setEvento] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;

    async function cargarEvento() {
      try {
        setCargando(true);
        setError("");

        const resultado = await apiFetch(
          `/api/eventos/${id}/`,
          { public: true }
        );

        if (activo) {
          setEvento(resultado);
        }
      } catch (err) {
        if (activo) {
          setError(
            err.status === 404
              ? "El evento que buscas no existe."
              : err.message || "No se pudo cargar el evento."
          );
        }
      } finally {
        if (activo) {
          setCargando(false);
        }
      }
    }

    cargarEvento();

    return () => {
      activo = false;
    };
  }, [id]);

  function formatearFecha(fecha) {
    return new Date(fecha).toLocaleString("es-CO", {
      dateStyle: "long",
      timeStyle: "short",
    });
  }

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-3xl mx-auto">
        <Link
          to={{ pathname: "/eventos", search }}
          className="inline-block mb-6 text-blue-600 font-medium hover:underline"
        >
          Volver a eventos
        </Link>

        {cargando && (
          <div className="bg-white rounded-xl shadow p-8 text-center">
            <p className="text-gray-600">Cargando evento...</p>
          </div>
        )}

        {!cargando && error && (
          <div className="bg-red-100 text-red-700 rounded-xl p-6">
            {error}
          </div>
        )}

        {!cargando && evento && (
          <article className="bg-white rounded-xl shadow-md p-8">
            <h1 className="text-3xl font-bold text-gray-800 mb-6">
              {evento.nombre}
            </h1>

            <div className="space-y-5">
              <div>
                <h2 className="font-semibold text-gray-700">
                  Descripción
                </h2>
                <p className="text-gray-600 mt-1 whitespace-pre-line">
                  {evento.descripcion || "Sin descripción disponible."}
                </p>
              </div>

              <div>
                <h2 className="font-semibold text-gray-700">
                  Fecha y hora
                </h2>
                <p className="text-gray-600 mt-1">
                  {formatearFecha(evento.fecha)}
                </p>
              </div>

              <div>
                <h2 className="font-semibold text-gray-700">
                  Lugar
                </h2>
                <p className="text-gray-600 mt-1">
                  {evento.lugar || "No especificado"}
                </p>
              </div>

              <div>
                <h2 className="font-semibold text-gray-700">
                  Cupos disponibles
                </h2>
                <p className="text-gray-600 mt-1">
                  {evento.cupos_disponibles} de {evento.cupo}
                </p>
              </div>

              <div className="border-t pt-5">
                <h2 className="font-semibold text-gray-700">
                  Creado por
                </h2>
                <p className="text-gray-600 mt-1">
                  {evento.creado_por_nombre || "No especificado"}
                </p>
              </div>
            </div>
          </article>
        )}
      </div>
    </div>
  );
}

export default DetalleEvento;
