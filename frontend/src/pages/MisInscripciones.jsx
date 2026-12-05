import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";
import { mensajeErrorDeConsulta } from "../services/mensajes";

async function obtenerTodos(endpoint, signal) {
  let siguiente = endpoint;
  const registros = [];

  while (siguiente) {
    signal.throwIfAborted();
    const respuesta = await apiFetch(siguiente, { signal });
    if (!Array.isArray(respuesta?.results)) throw new Error("Respuesta sin resultados paginados.");
    registros.push(...respuesta.results);
    if (respuesta.next) {
      const url = new URL(respuesta.next, new URL(siguiente, window.location.origin));
      siguiente = url.pathname + url.search;
    } else {
      siguiente = null;
    }
  }

  return registros;
}

const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
});

function ListaInscripciones() {
  const [inscripciones, setInscripciones] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    const { signal } = control;

    async function cargarInscripciones() {
      try {
        const perfil = await apiFetch("/api/yo/", { signal });
        if (!Number.isInteger(perfil?.id)) throw new Error("Perfil sin identificador de usuario.");
        const registros = await obtenerTodos("/api/inscripciones/", signal);
        const propias = registros.filter(({ creado_por }) => creado_por === perfil.id);
        const listaEventos = propias.length ? await obtenerTodos("/api/eventos/", signal) : [];

        if (signal.aborted) return;
        setInscripciones(propias);
        setEventos(listaEventos);
      } catch (err) {
        if (!signal.aborted) setError(mensajeErrorDeConsulta(err));
      } finally {
        if (!signal.aborted) setCargando(false);
      }
    }

    cargarInscripciones();
    return () => control.abort();
  }, [intento]);

  function reintentar() {
    setCargando(true);
    setError("");
    setIntento((valor) => valor + 1);
  }

  return (
    <main className="contenedor-maqueta">
      <section aria-labelledby="mis-inscripciones-titulo">
        <div className="encabezado-panel">
          <h1 id="mis-inscripciones-titulo" className="titulo-maqueta">Mis inscripciones</h1>
          <Link to="/eventos" className="enlace-volver">Volver a eventos</Link>
        </div>

        {cargando ? (
          <p className="panel-maqueta estado-pantalla" data-estado="carga" role="status">Cargando tus inscripciones…</p>
        ) : error ? (
          <div className="panel-maqueta estado-pantalla" data-estado="error">
            <h2>No se pudieron cargar tus inscripciones</h2>
            <p role="alert">{error}</p>
            <button type="button" className="boton-maqueta" onClick={reintentar}>Reintentar</button>
          </div>
        ) : inscripciones.length === 0 ? (
          <div className="panel-maqueta estado-pantalla" data-estado="vacio">
            <h2>Aún no te has inscrito en ningún evento</h2>
            <p>Cuando te inscribas en un evento o taller, podrás consultar aquí sus detalles y el estado de tu asistencia.</p>
            <Link to="/eventos" className="boton-maqueta boton-principal">Explorar eventos</Link>
          </div>
        ) : (
          <div className="tarjetas-inscripciones">
            {inscripciones.map((inscripcion) => {
              const evento = eventos.find(({ id }) => Number(id) === Number(inscripcion.evento));
              return (
                <article key={inscripcion.id} className="panel-maqueta">
                  <h2 className="titulo-tabla">{inscripcion.evento_nombre || evento?.nombre || "Evento"}</h2>
                  <dl className="datos-detalle">
                    <div>
                      <dt>Fecha del evento</dt>
                      <dd>{evento?.fecha ? formatoFecha.format(new Date(evento.fecha)) : "No disponible"}</dd>
                    </div>
                    <div>
                      <dt>Lugar</dt>
                      <dd>{evento?.lugar || "No disponible"}</dd>
                    </div>
                    <div>
                      <dt>Fecha de inscripción</dt>
                      <dd>{formatoFecha.format(new Date(inscripcion.fecha_inscripcion))}</dd>
                    </div>
                  </dl>
                  <span className="estado-asistencia" data-asistio={inscripcion.asistio}>
                    {inscripcion.asistio ? "Asistencia registrada" : "Asistencia pendiente"}
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

export default function MisInscripciones() {
  const { usuario } = useAuth();
  return usuario ? <ListaInscripciones key={usuario.uid} /> : null;
}
