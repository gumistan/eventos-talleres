
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";

function mensajeError(err, alternativa) {
  if (err.data?.detail) return err.data.detail;
  if (err.status === 401) return "Inicia sesión para editar este evento.";
  if (err.status === 403) return "No tienes permiso para modificar este evento.";
  if (err.status === 409) return "No se puede eliminar este evento porque ya tiene inscripciones.";
  return alternativa;
}

function EditarEvento() {
  const { id } = useParams();
  const { search } = useLocation();
  const lista = { pathname: "/eventos", search };
  const { usuario } = useAuth();
  const ruta = `/api/eventos/${id}/`;
  const [resultado, setResultado] = useState(null);
  const [reintento, setReintento] = useState(0);
  const consulta =
    resultado?.ruta === ruta && resultado.usuario === usuario &&
    resultado.reintento === reintento
      ? resultado
      : null;

  useEffect(() => {
    const control = new AbortController();
    const solicitud = { ruta, usuario, reintento };

    apiFetch(ruta, { signal: control.signal })
      .then((evento) => {
        if (!control.signal.aborted) setResultado({ ...solicitud, evento });
      })
      .catch((err) => {
        if (!control.signal.aborted) {
          setResultado({
            ...solicitud,
            error: mensajeError(err, "No se pudo cargar el evento."),
          });
        }
      });

    return () => control.abort();
  }, [ruta, usuario, reintento]);

  return (
    <main className="contenedor-maqueta">
      <section className="panel-maqueta" aria-labelledby="titulo-editar-evento">
        <div className="encabezado-panel">
          <h1 id="titulo-editar-evento">Editar evento</h1>
          <Link to={lista} className="enlace-volver">Volver a eventos</Link>
        </div>

        {!consulta ? (
          <p role="status" className="estado-pantalla" data-estado="carga">Cargando evento…</p>
        ) : consulta.error ? (
          <div className="estado-pantalla" data-estado="error">
            <p role="alert">{consulta.error}</p>
            <button type="button" className="boton-maqueta" onClick={() => setReintento((intento) => intento + 1)}>
              Reintentar
            </button>
          </div>
        ) : consulta.evento?.es_creador === true ? (
          <FormularioEvento evento={consulta.evento} ruta={ruta} lista={lista} />
        ) : (
          <div role="alert" className="estado-pantalla" data-estado="error">
            <h2>Este evento no es tuyo</h2>
            <p>No tienes permiso para editar ni eliminar este evento.</p>
          </div>
        )}
      </section>
    </main>
  );
}

function FormularioEvento({ evento, ruta, lista }) {
  const navigate = useNavigate();
  const solicitud = useRef(null);
  const fechaLocal = new Date(evento.fecha);
  const fechaInicial = Number.isNaN(fechaLocal.getTime())
    ? ""
    : new Date(fechaLocal.getTime() - fechaLocal.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

  const [formulario, setFormulario] = useState({
    nombre: evento.nombre ?? "",
    descripcion: evento.descripcion ?? "",
    fecha: fechaInicial,
    lugar: evento.lugar ?? "",
    cupo: String(evento.cupo ?? ""),
  });
  const [accion, setAccion] = useState(null);
  const [errores, setErrores] = useState({});

  useEffect(() => () => solicitud.current?.abort(), []);

  function manejarCambio(e) {
    const { name, value } = e.target;

    setFormulario((anterior) => ({
      ...anterior,
      [name]: value,
    }));

    setErrores((anterior) => ({
      ...anterior,
      [name]: "",
      general: "",
    }));
  }

  function manejarEnvio(e) {
    e.preventDefault();
    if (solicitud.current) return;

    if (Number(formulario.cupo) < 1) {
      setErrores({
        cupo: "El cupo debe ser al menos 1.",
      });
      return;
    }

    const fechaEvento = new Date(formulario.fecha);

    if (Number.isNaN(fechaEvento.getTime())) {
      setErrores({
        fecha: "Ingresa una fecha válida.",
      });
      return;
    }

    modificarEvento("PATCH", {
      ...formulario,
      cupo: Number(formulario.cupo),
      fecha: formulario.fecha === fechaInicial ? evento.fecha : fechaEvento.toISOString(),
    });
  }

  function manejarEliminacion() {
    if (solicitud.current) return;

    const confirmar = window.confirm(
      "¿Estás seguro de que deseas eliminar este evento? Esta acción no se puede deshacer."
    );
    if (confirmar) modificarEvento("DELETE");
  }

  async function modificarEvento(method, datos) {
    const control = new AbortController();
    solicitud.current = control;
    setAccion(method);
    setErrores({});

    try {
      await apiFetch(ruta, {
        method,
        body: datos && JSON.stringify(datos),
        signal: control.signal,
      });

      if (!control.signal.aborted) navigate(lista);
    } catch (err) {
      if (control.signal.aborted) return;

      const erroresCampos = {};
      const generales = [];
      const datosError = err.data;
      if (
        err.status === 400 && datosError && typeof datosError === "object" &&
        !Array.isArray(datosError)
      ) {
        for (const [campo, mensajes] of Object.entries(datosError)) {
          const mensaje = Array.isArray(mensajes) ? mensajes.join(", ") : String(mensajes);

          if (Object.hasOwn(formulario, campo)) {
            erroresCampos[campo] = mensaje;
          } else {
            generales.push(mensaje);
          }
        }
      }
      if (generales.length) erroresCampos.general = generales.join(" ");

      const alternativa = method === "PATCH"
        ? "No se pudo actualizar el evento."
        : "No se pudo eliminar el evento.";
      setErrores(Object.keys(erroresCampos).length
        ? erroresCampos
        : { general: mensajeError(err, alternativa) });
    } finally {
      solicitud.current = null;
      if (!control.signal.aborted) setAccion(null);
    }
  }

  function mostrarError(campo) {
    return errores[campo] ? (
      <p id={`editar-evento-${campo}-error`} role="alert" className="error-campo">
        {errores[campo]}
      </p>
    ) : null;
  }

  return (
    <form
      onSubmit={manejarEnvio}
      aria-busy={accion !== null}
      className="formulario-maqueta"
    >
      <div className="campo-formulario">
        <label htmlFor="editar-evento-nombre">
          Nombre del evento
        </label>
        <input
          type="text"
          name="nombre"
          id="editar-evento-nombre"
          aria-invalid={Boolean(errores.nombre)}
          aria-describedby={errores.nombre ? "editar-evento-nombre-error" : undefined}
          value={formulario.nombre}
          onChange={manejarCambio}
          required
          maxLength={120}
        />
        {mostrarError("nombre")}
      </div>

      <div className="campo-formulario">
        <label htmlFor="editar-evento-descripcion">
          Descripción
        </label>
        <textarea
          name="descripcion"
          id="editar-evento-descripcion"
          aria-invalid={Boolean(errores.descripcion)}
          aria-describedby={errores.descripcion ? "editar-evento-descripcion-error" : undefined}
          value={formulario.descripcion}
          onChange={manejarCambio}
          rows="3"
        />
        {mostrarError("descripcion")}
      </div>

      <div className="campos-en-linea">
        <div className="campo-formulario">
          <label htmlFor="editar-evento-fecha">
            Fecha y hora
          </label>
          <input
            type="datetime-local"
            name="fecha"
            id="editar-evento-fecha"
            aria-invalid={Boolean(errores.fecha)}
            aria-describedby={errores.fecha ? "editar-evento-fecha-error" : undefined}
            value={formulario.fecha}
            onChange={manejarCambio}
            required
          />
          {mostrarError("fecha")}
        </div>

        <div className="campo-formulario">
          <label htmlFor="editar-evento-lugar">
            Lugar
          </label>
          <input
            type="text"
            name="lugar"
            id="editar-evento-lugar"
            aria-invalid={Boolean(errores.lugar)}
            aria-describedby={errores.lugar ? "editar-evento-lugar-error" : undefined}
            value={formulario.lugar}
            onChange={manejarCambio}
            required
            maxLength={120}
          />
          {mostrarError("lugar")}
        </div>
      </div>

      <div className="campo-formulario campo-cupo">
        <label htmlFor="editar-evento-cupo">
          Cupo
        </label>
        <input
          type="number"
          name="cupo"
          id="editar-evento-cupo"
          aria-invalid={Boolean(errores.cupo)}
          aria-describedby={errores.cupo ? "editar-evento-cupo-error" : undefined}
          value={formulario.cupo}
          onChange={manejarCambio}
          min="1"
          required
        />
        {mostrarError("cupo")}
      </div>

      {errores.general && (
        <div role="alert" className="aviso-error">
          {errores.general}
        </div>
      )}

      <div className="acciones-formulario">
        <button
          type="submit"
          disabled={accion !== null}
          className="boton-maqueta boton-principal boton-formulario"
        >
          {accion === "PATCH" ? "Guardando cambios…" : "Guardar cambios"}
        </button>

        <button
          type="button"
          onClick={manejarEliminacion}
          disabled={accion !== null}
          className="boton-maqueta boton-peligro-solido boton-formulario"
        >
          {accion === "DELETE" ? "Eliminando evento…" : "Eliminar evento"}
        </button>
      </div>
    </form>
  );
}

export default EditarEvento;
