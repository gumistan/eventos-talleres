
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";

function InscritosEvento() {
  const { id } = useParams();

  return <ListadoInscritos key={id} id={id} />;
}

function ListadoInscritos({ id }) {
  const { search } = useLocation();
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
          setDetalle({ error: err.data?.detail || "No se pudo cargar el evento." });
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
          error: err.data?.detail || "No se pudieron cargar los inscritos. Inténtalo de nuevo.",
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
    if (!puedeMarcar || inscrito.es_creador !== true || actualizando !== null ||
        inscrito.asistio || asistenciasConfirmadas.has(inscripcionId)) return;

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
          "No se pudo registrar la asistencia. Inténtalo de nuevo.",
      });
    } finally {
      if (asistenciaConfirmada) {
        setAsistenciasConfirmadas((anteriores) => new Set(anteriores).add(inscripcionId));
      }
      setActualizando(null);
    }
  }

  return (
    <main className="contenedor-maqueta">
      <section className="panel-maqueta" aria-labelledby="titulo-inscritos">
        <div className="encabezado-panel">
          <div>
            <h1 id="titulo-inscritos" className="titulo-maqueta">Personas inscritas</h1>
            {detalle?.evento && <p className="subtitulo-maqueta">{detalle.evento.nombre}</p>}
          </div>
          <Link to={{ pathname: "/eventos", search }} className="boton-maqueta boton-principal">
            Volver a eventos
          </Link>
        </div>

        {cargando && (
          <p className="estado-pantalla" data-estado="carga" role="status">
            Cargando personas inscritas de la página {pagina}…
          </p>
        )}

        {errorCarga && (
          <div className="estado-pantalla" data-estado="error">
            <p role="alert">{errorCarga}</p>
            <button type="button" className="boton-maqueta mt-2" onClick={() => cambiarPagina(pagina)}>
              Reintentar
            </button>
          </div>
        )}

        {error && <p className="aviso-error" role="alert">{error}</p>}

        {datos && (
          <h2 id="lista-inscritos" className="titulo-tabla">Lista de inscritos ({datos.count})</h2>
        )}

        {datos?.count === 0 && (
          <p className="estado-pantalla" data-estado="vacio" role="status">Todavía no hay personas inscritas.</p>
        )}

        {datos?.count > 0 && (
          <>
            <div className="desplazamiento-tabla" tabIndex={0} role="region" aria-labelledby="lista-inscritos">
              <table className="tabla-inscritos" aria-labelledby="lista-inscritos">
                <thead>
                  <tr>
                    <th scope="col">Nombre</th>
                    <th scope="col">Correo</th>
                    <th scope="col">Programa</th>
                    <th scope="col">Asistencia</th>
                    {mostrarAcciones && <th scope="col">Acción</th>}
                  </tr>
                </thead>
                <tbody>
                  {inscritos.map((inscrito) => {
                    const asistio = inscrito.asistio || asistenciasConfirmadas.has(inscrito.inscripcion_id);
                    return (
                      <tr key={inscrito.inscripcion_id}>
                        <td>
                          <span className="nombre-inscrito">
                            {inscrito.nombre && (
                              <span className="avatar-maqueta" aria-hidden="true">
                                {inscrito.nombre.trim().split(/\s+/).slice(0, 2)
                                  .map((palabra) => Array.from(palabra)[0]).join("").toLocaleUpperCase("es")}
                              </span>
                            )}
                            {inscrito.nombre || "No disponible"}
                          </span>
                        </td>
                        <td>{inscrito.correo || "No disponible"}</td>
                        <td>{inscrito.programa || "No disponible"}</td>
                        <td>
                          <span className="estado-asistencia" data-asistio={asistio}>
                            {asistio ? "Registrada" : "Pendiente"}
                          </span>
                        </td>
                        {mostrarAcciones && (
                          <td>
                            {inscrito.es_creador === true && (
                              <button
                                type="button"
                                onClick={() => marcarAsistencia(inscrito)}
                                disabled={asistio || actualizando !== null}
                                className={`boton-maqueta${asistio ? "" : " boton-principal"}`}
                              >
                                {asistio ? "Ya asistió" : actualizando === inscrito.inscripcion_id
                                  ? "Guardando…" : "Marcar asistencia"}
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

            <nav aria-label="Páginas de inscritos" className="paginacion-eventos paginacion-inscritos">
              <div className="acciones-evento">
                <button
                  type="button"
                  disabled={cargando || !datos.previous}
                  onClick={() => cambiarPagina(consulta.pagina - 1)}
                  className="boton-maqueta"
                >
                  Anterior
                </button>
                <span>Página {consulta.pagina}</span>
                <button
                  type="button"
                  disabled={cargando || !datos.next}
                  onClick={() => cambiarPagina(consulta.pagina + 1)}
                  className="boton-maqueta"
                >
                  Siguiente
                </button>
              </div>
            </nav>
          </>
        )}
      </section>
    </main>
  );
}

export default InscritosEvento;
