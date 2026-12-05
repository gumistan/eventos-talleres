
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { BarraOcupacion } from "../components/ListaEventos";
import InscripcionEvento from "../components/InscripcionEvento";
import { apiFetch } from "../services/api";

const formatoFecha = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeStyle: "short" });
const erroresEliminar = {
  401: "Inicia sesión para eliminar este evento.",
  403: "No tienes permiso para eliminar este evento.",
  409: "No se puede eliminar este evento porque ya tiene inscripciones.",
};

export default function DetalleEvento() {
  const { id } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { usuario, cargando: cargandoSesion } = useAuth();
  const ruta = `/api/eventos/${id}/`;
  const lista = { pathname: "/eventos", search };
  const [resultado, setResultado] = useState(null);
  const [revision, setRevision] = useState(0);
  const [inscripcionConfirmada, setInscripcionConfirmada] = useState(null);
  const [eliminacion, setEliminacion] = useState(null);
  const borrado = useRef(null);
  const avisoInscripcion = useRef(null);

  const consulta = resultado?.id === id && resultado.usuario === usuario && resultado.revision === revision
    ? resultado
    : null;
  const evento = consulta?.evento;
  const puedeEditar = !cargandoSesion && Boolean(usuario) && evento?.es_creador === true;
  const estadoBorrado = eliminacion?.id === id && eliminacion.usuario === usuario ? eliminacion : null;

  useEffect(() => {
    const control = new AbortController();
    const solicitud = { id, usuario, revision };

    async function cargarDetalle() {
      try {
        let datos;
        try {
          datos = await apiFetch(ruta, { public: !usuario, signal: control.signal });
        } catch (err) {
          if (control.signal.aborted || !usuario || ![401, 403].includes(err.status)) throw err;
          datos = await apiFetch(ruta, { public: true, signal: control.signal });
        }
        if (!control.signal.aborted) setResultado({ ...solicitud, evento: datos });
      } catch (err) {
        if (!control.signal.aborted) {
          const error = err.status === 404
            ? "El evento que buscas no existe."
            : err.data?.detail || "No se pudo cargar el evento. Inténtalo de nuevo.";
          setResultado({ ...solicitud, error });
        }
      }
    }

    cargarDetalle();
    return () => control.abort();
  }, [id, ruta, usuario, revision]);

  useEffect(() => {
    if (inscripcionConfirmada?.id === id && inscripcionConfirmada.usuario === usuario) {
      avisoInscripcion.current?.focus();
    }
  }, [id, inscripcionConfirmada, usuario]);

  useEffect(() => () => {
    borrado.current?.abort();
    borrado.current = null;
  }, [id, usuario]);

  async function eliminarEvento() {
    if (!puedeEditar || borrado.current) return;
    if (!window.confirm("¿Estás seguro de que deseas eliminar este evento? Esta acción no se puede deshacer.")) return;

    const control = new AbortController();
    borrado.current = control;
    setEliminacion({ id, usuario, enviando: true });

    try {
      await apiFetch(ruta, { method: "DELETE", signal: control.signal });
      if (!control.signal.aborted) navigate(lista);
    } catch (err) {
      if (!control.signal.aborted) {
        const error = err.data?.detail || erroresEliminar[err.status] || "No se pudo eliminar el evento. Inténtalo de nuevo.";
        setEliminacion({ id, usuario, error });
      }
    } finally {
      if (borrado.current === control) borrado.current = null;
    }
  }

  function confirmarInscripcion() {
    setInscripcionConfirmada({ id, usuario });
    setRevision((valor) => valor + 1);
  }

  return (
    <main className="contenedor-maqueta">
      <article className="panel-maqueta" aria-labelledby={evento ? "titulo-detalle" : undefined}>
        <Link to={lista} className="enlace-volver">Volver a eventos</Link>
        {!consulta ? (
          <p className="estado-pantalla" data-estado="carga" role="status">Cargando evento…</p>
        ) : consulta.error ? (
          <div className="estado-pantalla" data-estado="error">
            <p role="alert">{consulta.error}</p>
            <button type="button" className="boton-maqueta" onClick={() => setRevision((valor) => valor + 1)}>
              Reintentar
            </button>
          </div>
        ) : (
          <div className="detalle-columnas">
            <div>
              <h1 id="titulo-detalle" className="titulo-detalle">{evento.nombre}</h1>
              <dl className="datos-detalle">
                <div>
                  <dt>Descripción</dt>
                  <dd>{evento.descripcion || "Sin descripción disponible."}</dd>
                </div>
                <div>
                  <dt>Fecha y hora</dt>
                  <dd><time dateTime={evento.fecha}>{formatoFecha.format(new Date(evento.fecha))}</time></dd>
                </div>
                <div>
                  <dt>Lugar</dt>
                  <dd>{evento.lugar || "No especificado"}</dd>
                </div>
              </dl>
              <p className="autor-detalle">
                Creado por <strong>{evento.creado_por_nombre || "No especificado"}</strong>
              </p>
            </div>

            <aside className="detalle-cupos" aria-labelledby="detalle-disponibilidad">
              <div>
                <p className="detalle-total-cupos">{evento.cupos_disponibles} de {evento.cupo}</p>
                <h2 id="detalle-disponibilidad">Cupos disponibles</h2>
              </div>
              <BarraOcupacion evento={evento} />
              <InscripcionEvento evento={evento} alCompletar={confirmarInscripcion} mostrarEstadoCerrado />
              <Link to={{ pathname: `/eventos/${id}/inscritos`, search }} className="boton-maqueta">
                Ver inscritos
              </Link>
              {puedeEditar && (
                <div className="acciones-evento">
                  <Link to={{ pathname: `/eventos/${id}/editar`, search }} className="boton-maqueta">Editar</Link>
                  <button
                    type="button"
                    className="boton-maqueta boton-peligro"
                    disabled={estadoBorrado?.enviando}
                    onClick={eliminarEvento}
                  >
                    {estadoBorrado?.enviando ? "Eliminando…" : "Eliminar evento"}
                  </button>
                </div>
              )}
              {estadoBorrado?.error && (
                <p className="aviso-error" role="alert">{estadoBorrado.error}</p>
              )}
            </aside>
          </div>
        )}
        {inscripcionConfirmada?.id === id && inscripcionConfirmada.usuario === usuario && (
          <p ref={avisoInscripcion} tabIndex={-1} className="aviso-exito" role="status">
            Tu inscripción se realizó correctamente.
          </p>
        )}
      </article>
    </main>
  );
}
