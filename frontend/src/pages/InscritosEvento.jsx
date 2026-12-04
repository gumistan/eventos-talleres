
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";

function InscritosEvento() {
  const { id } = useParams();

  return <ListadoInscritos key={id} id={id} />;
}

function ListadoInscritos({ id }) {
  const { usuario, cargando: cargandoSesion } = useAuth();
  const [pagina, setPagina] = useState(1);
  const [reintento, setReintento] = useState(0);
  const [detalle, setDetalle] = useState(null);
  const [estado, setEstado] = useState(null);
  const [errorAccion, setErrorAccion] = useState(null);
  const [actualizando, setActualizando] = useState(null);
  const [asistenciasConfirmadas, setAsistenciasConfirmadas] = useState(() => new Set());

  useEffect(() => {
    const control = new AbortController();

    apiFetch(`/api/eventos/${id}/`, { public: true, signal: control.signal })
      .then((evento) => {
        if (!control.signal.aborted) setDetalle({ evento });
      })
      .catch((err) => {
        if (!control.signal.aborted) {
          setDetalle({ error: err.data?.detail || err.message || "No se pudo cargar el evento." });
        }
      });

    return () => control.abort();
  }, [id]);

  useEffect(() => {
    const control = new AbortController();
    const opciones = { signal: control.signal };
    const ruta = `/api/eventos/${id}/inscritos/?page=${pagina}`;
    const solicitud = { pagina, usuario, reintento };

    async function consultarInscritos() {
      try {
        const datos = await apiFetch(ruta, { ...opciones, public: !usuario });
        return { datos, usuario };
      } catch (err) {
        if (control.signal.aborted || !usuario || ![401, 403].includes(err.status)) {
          throw err;
        }

        const datos = await apiFetch(ruta, { ...opciones, public: true });
        return {
          datos,
          usuario: null,
          error: err.data?.detail || err.message,
        };
      }
    }

    consultarInscritos()
      .then((resultado) => {
        if (!control.signal.aborted) {
          setEstado({ ...solicitud, consulta: { ...resultado, pagina } });
        }
      })
      .catch((err) => {
        if (control.signal.aborted) return;

        setEstado((anterior) => ({
          ...solicitud,
          consulta: anterior?.consulta,
          error: err.data?.detail || err.message || "No se pudieron cargar los inscritos.",
        }));
      });

    return () => control.abort();
  }, [id, pagina, reintento, usuario]);

  const consulta = estado?.consulta;
  const datos = consulta?.datos;
  const inscritos = datos?.results ?? [];
  const cargando =
    estado?.pagina !== pagina || estado.usuario !== usuario ||
    estado.reintento !== reintento;
  const errorCarga = cargando ? "" : estado.error;
  const puedeMarcar =
    !cargando && !errorCarga && !cargandoSesion && Boolean(usuario) &&
    consulta?.usuario === usuario;
  const mostrarAcciones =
    puedeMarcar && inscritos.some((inscrito) => inscrito.es_creador === true);
  const error = errorAccion && errorAccion.usuario === usuario && errorAccion.pagina === consulta?.pagina
    ? errorAccion.mensaje
    : (!cargando && !errorCarga && consulta?.error) || detalle?.error;

  function cambiarPagina(nuevaPagina) {
    if (nuevaPagina === pagina) {
      setReintento((intento) => intento + 1);
    } else {
      setPagina(nuevaPagina);
    }
  }

  async function marcarAsistencia(inscrito) {
    const inscripcionId = inscrito.inscripcion_id;
    if (!puedeMarcar || inscrito.es_creador !== true || actualizando !== null) return;

    setActualizando(inscripcionId);
    setErrorAccion(null);
    let asistenciaConfirmada = false;

    try {
      await apiFetch(
        `/api/inscripciones/${inscripcionId}/marcar-asistencia/`,
        { method: "POST" }
      );
      asistenciaConfirmada = true;
    } catch (err) {
      const errorCampo = err.data?.asistio;
      const mensajeAsistio = Array.isArray(errorCampo) ? errorCampo.join(" ") : errorCampo;
      // La acción devuelve un 400 en asistio cuando la asistencia ya estaba registrada.
      asistenciaConfirmada = err.status === 400 && Boolean(mensajeAsistio);
      setErrorAccion({
        usuario,
        pagina: consulta.pagina,
        mensaje: [err.data?.detail, mensajeAsistio].filter(Boolean).join(" ") ||
          err.message || "No se pudo registrar la asistencia.",
      });
    } finally {
      if (asistenciaConfirmada) {
        setAsistenciasConfirmadas((anteriores) => new Set(anteriores).add(inscripcionId));
      }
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
            {detalle?.evento && (
              <p className="text-gray-500 mt-1">{detalle.evento.nombre}</p>
            )}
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
          <div role="status" className="bg-white rounded-xl shadow p-4 mb-6 text-center">
            Cargando personas inscritas de la página {pagina}…
          </div>
        )}

        {errorCarga && (
          <div className="bg-red-100 text-red-700 p-5 rounded-xl mb-6">
            <p role="alert">{errorCarga}</p>
            <button
              type="button"
              onClick={() => cambiarPagina(pagina)}
              className="mt-2 font-medium underline"
            >
              Reintentar
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-100 text-red-700 p-5 rounded-xl mb-6">
            {error}
          </div>
        )}

        {datos && datos.count === 0 && (
          <div className="bg-white rounded-xl shadow p-8 text-center">
            <h2 className="text-xl font-semibold text-gray-800">
              Lista de inscritos ({datos.count})
            </h2>
            <p className="text-gray-600 mt-2">
              Todavía no hay personas inscritas.
            </p>
          </div>
        )}

        {datos && datos.count > 0 && (
          <div className="bg-white rounded-xl shadow overflow-hidden">
            <div className="p-6 border-b">
              <h2 className="text-lg font-semibold text-gray-800">
                Lista de inscritos ({datos.count})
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
                    {mostrarAcciones && <th className="px-6 py-4">Acción</th>}
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {inscritos.map((inscrito) => {
                    const asistio =
                      inscrito.asistio || asistenciasConfirmadas.has(inscrito.inscripcion_id);

                    return (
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
                          {asistio ? (
                            <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
                              Registrada
                            </span>
                          ) : (
                            <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-sm">
                              Pendiente
                            </span>
                          )}
                        </td>

                        {mostrarAcciones && (
                          <td className="px-6 py-4">
                            {inscrito.es_creador === true && (
                              <button
                                type="button"
                                onClick={() => marcarAsistencia(inscrito)}
                                disabled={asistio || actualizando !== null}
                                className="bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                              >
                                {asistio
                                  ? "Ya asistió"
                                  : actualizando === inscrito.inscripcion_id
                                    ? "Guardando..."
                                    : "Marcar asistencia"}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <nav
              aria-label="Páginas de inscritos"
              className="flex flex-wrap items-center justify-end gap-4 border-t px-6 py-4"
            >
              <button
                type="button"
                disabled={cargando || !datos.previous}
                onClick={() => cambiarPagina(consulta.pagina - 1)}
                className="rounded-lg border px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Anterior
              </button>
              <span>Página {consulta.pagina}</span>
              <button
                type="button"
                disabled={cargando || !datos.next}
                onClick={() => cambiarPagina(consulta.pagina + 1)}
                className="rounded-lg border px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Siguiente
              </button>
            </nav>
          </div>
        )}
      </main>
    </div>
  );
}

export default InscritosEvento;
