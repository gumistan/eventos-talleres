
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../services/api";

function InscritosEvento() {
  const { id } = useParams();

  const [inscritos, setInscritos] = useState([]);
  const [evento, setEvento] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [actualizando, setActualizando] = useState(null);

  useEffect(() => {
    let activo = true;

    async function cargarInscritos() {
      try {
        setCargando(true);
        setError("");

        const [datosEvento, respuesta] = await Promise.all([
          apiFetch(`/api/eventos/${id}/`),
          apiFetch(`/api/eventos/${id}/inscritos/`),
        ]);

        if (!activo) return;

        setEvento(datosEvento);
        setInscritos(respuesta.results || []);
      } catch (err) {
        if (activo) {
          setError(
            err.data?.detail ||
            err.message ||
            "No se pudieron cargar los inscritos."
          );
        }
      } finally {
        if (activo) setCargando(false);
      }
    }

    cargarInscritos();

    return () => {
      activo = false;
    };
  }, [id]);

  async function marcarAsistencia(inscripcionId) {
    try {
      setActualizando(inscripcionId);
      setError("");

      await apiFetch(
        `/api/inscripciones/${inscripcionId}/marcar-asistencia/`,
        { method: "POST" }
      );

      setInscritos((anteriores) =>
        anteriores.map((inscrito) =>
          inscrito.inscripcion_id === inscripcionId
            ? { ...inscrito, asistio: true }
            : inscrito
        )
      );
    } catch (err) {
      setError(
        err.data?.detail ||
        err.message ||
        "No se pudo registrar la asistencia."
      );
    } finally {
      setActualizando(null);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-6 py-5 flex justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">
              Personas inscritas
            </h1>
            <p className="text-gray-500 mt-1">
              {evento?.nombre || "Cargando evento..."}
            </p>
          </div>

          <Link
            to="/eventos"
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            Volver a eventos
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {cargando && (
          <div className="bg-white rounded-xl shadow p-8 text-center">
            Cargando personas inscritas...
          </div>
        )}

        {!cargando && error && (
          <div className="bg-red-100 text-red-700 p-5 rounded-xl mb-6">
            {error}
          </div>
        )}

        {!cargando && !error && inscritos.length === 0 && (
          <div className="bg-white rounded-xl shadow p-8 text-center">
            <h2 className="text-xl font-semibold text-gray-800">
              Todavía no hay personas inscritas
            </h2>
            <p className="text-gray-600 mt-2">
              Cuando alguien se inscriba, aparecerá en esta lista.
            </p>
          </div>
        )}

        {!cargando && inscritos.length > 0 && (
          <div className="bg-white rounded-xl shadow overflow-hidden">
            <div className="p-6 border-b">
              <h2 className="text-lg font-semibold text-gray-800">
                Lista de inscritos ({inscritos.length})
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-gray-50 text-gray-600 text-sm">
                  <tr>
                    <th className="px-6 py-4">Nombre</th>
                    <th className="px-6 py-4">Correo</th>
                    <th className="px-6 py-4">Programa</th>
                    <th className="px-6 py-4">Asistencia</th>
                    <th className="px-6 py-4">Acción</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {inscritos.map((inscrito) => (
                    <tr key={inscrito.inscripcion_id}>
                      <td className="px-6 py-4">
                        {inscrito.nombre || "No disponible"}
                      </td>

                      <td className="px-6 py-4">
                        {inscrito.correo || "No disponible"}
                      </td>

                      <td className="px-6 py-4">
                        {inscrito.programa || "No disponible"}
                      </td>

                      <td className="px-6 py-4">
                        {inscrito.asistio ? (
                          <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
                            Registrada
                          </span>
                        ) : (
                          <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-sm">
                            Pendiente
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <button
                          onClick={() =>
                            marcarAsistencia(inscrito.inscripcion_id)
                          }
                          disabled={
                            inscrito.asistio ||
                            actualizando === inscrito.inscripcion_id
                          }
                          className="bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                        >
                          {inscrito.asistio
                            ? "Ya asistió"
                            : actualizando === inscrito.inscripcion_id
                              ? "Guardando..."
                              : "Marcar asistencia"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default InscritosEvento;
