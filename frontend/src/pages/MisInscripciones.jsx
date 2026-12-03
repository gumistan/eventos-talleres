
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../services/api";

async function obtenerTodos(endpoint) {
  let siguiente = endpoint;
  const registros = [];

  while (siguiente) {
    const respuesta = await apiFetch(siguiente);

    registros.push(...(respuesta.results || []));

    if (respuesta.next) {
      const url = new URL(respuesta.next);
      siguiente = `${url.pathname}${url.search}`;
    } else {
      siguiente = null;
    }
  }

  return registros;
}

function formatearFecha(fecha) {
  return new Date(fecha).toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function MisInscripciones() {
  const [inscripciones, setInscripciones] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;

    async function cargarInscripciones() {
      try {
        setCargando(true);
        setError("");

        // Consultar el asistente asociado al usuario.
        const asistente = await apiFetch(
          "/api/asistentes/mi-asistente/"
        );

        // Consultar sus inscripciones.
        const registros = await obtenerTodos(
          `/api/inscripciones/?asistente=${asistente.id}`
        );

        // Consultar los eventos para obtener fecha y lugar.
        const listaEventos = await obtenerTodos("/api/eventos/");

        if (!activo) return;

        setInscripciones(registros);
        setEventos(listaEventos);
      } catch (err) {
        if (activo) {
          setError(
            err.data?.detail ||
            err.message ||
            "No se pudieron cargar tus inscripciones."
          );
        }
      } finally {
        if (activo) {
          setCargando(false);
        }
      }
    }

    cargarInscripciones();

    return () => {
      activo = false;
    };
  }, []);

  function obtenerEvento(id) {
    return eventos.find(
      (evento) => Number(evento.id) === Number(id)
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">

      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-6 py-5 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">
              Mis inscripciones
            </h1>

            <p className="text-gray-500 mt-1">
              Consulta los eventos en los que participas.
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
            <p className="text-gray-600">
              Cargando tus inscripciones...
            </p>
          </div>
        )}

        {!cargando && error && (
          <div className="bg-red-100 text-red-700 p-5 rounded-xl">
            {error}
          </div>
        )}

        {!cargando && !error && inscripciones.length === 0 && (
          <div className="bg-white rounded-xl shadow p-8 text-center">
            <h2 className="text-xl font-semibold text-gray-800">
              Todavía no tienes inscripciones
            </h2>

            <p className="text-gray-600 mt-2">
              Explora los próximos eventos y encuentra uno que te interese.
            </p>

            <Link
              to="/eventos"
              className="inline-block mt-5 bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700"
            >
              Explorar eventos
            </Link>
          </div>
        )}

        {!cargando && !error && inscripciones.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

            {inscripciones.map((inscripcion) => {
              const evento = obtenerEvento(inscripcion.evento);

              return (
                <article
                  key={inscripcion.id}
                  className="bg-white rounded-xl shadow p-6"
                >
                  <h2 className="text-xl font-bold text-gray-800">
                    {inscripcion.evento_nombre ||
                      evento?.nombre ||
                      "Evento"}
                  </h2>

                  <div className="mt-4 space-y-3 text-sm text-gray-600">

                    <p>
                      <strong>Fecha:</strong>{" "}
                      {evento?.fecha
                        ? formatearFecha(evento.fecha)
                        : "No disponible"}
                    </p>

                    <p>
                      <strong>Lugar:</strong>{" "}
                      {evento?.lugar || "No disponible"}
                    </p>

                    <p>
                      <strong>Inscripción:</strong>{" "}
                      {formatearFecha(inscripcion.fecha_inscripcion)}
                    </p>

                    <p>
                      <strong>Asistencia:</strong>{" "}
                      {inscripcion.asistio
                        ? "Registrada"
                        : "Pendiente"}
                    </p>

                  </div>

                  <div className="mt-5">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-sm ${
                        inscripcion.asistio
                          ? "bg-green-100 text-green-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {inscripcion.asistio
                        ? "Asististe"
                        : "Inscripción confirmada"}
                    </span>
                  </div>
                </article>
              );
            })}

          </div>
        )}

      </main>
    </div>
  );
}

export default MisInscripciones;
