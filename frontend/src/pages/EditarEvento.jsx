
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";

function mensajeError(err, alternativa) {
  if (err.data?.detail) return err.data.detail;
  if (err.status === 401) return "Inicia sesión para editar este evento.";
  if (err.status === 403) return "No tienes permiso para modificar este evento.";
  if (err.status === 409) return "No se puede eliminar este evento porque ya tiene inscripciones.";
  return err.message || alternativa;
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
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-6 py-5 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-800">Editar evento</h1>

          <Link to={lista} className="text-blue-600 hover:text-blue-800">
            Volver a eventos
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {!consulta ? (
          <p role="status" className="bg-white rounded-xl p-6 text-gray-600">
            Cargando evento...
          </p>
        ) : consulta.error ? (
          <div className="bg-red-100 text-red-700 p-6 rounded-xl">
            <p role="alert">{consulta.error}</p>
            <button
              type="button"
              onClick={() => setReintento((intento) => intento + 1)}
              className="mt-2 font-medium underline"
            >
              Reintentar
            </button>
          </div>
        ) : consulta.evento?.es_creador === true ? (
          <FormularioEvento evento={consulta.evento} ruta={ruta} lista={lista} />
        ) : (
          <p role="alert" className="bg-red-100 text-red-700 p-6 rounded-xl">
            No tienes permiso para editar ni eliminar este evento.
          </p>
        )}
      </main>
    </div>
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
      <p id={`editar-evento-${campo}-error`} role="alert" className="text-red-600 text-sm mt-1">
        {errores[campo]}
      </p>
    ) : null;
  }

  return (
    <form
      onSubmit={manejarEnvio}
      className="bg-white rounded-xl shadow p-6 space-y-5"
    >
      <div>
        <label htmlFor="editar-evento-nombre" className="block text-sm font-medium text-gray-700 mb-2">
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
          className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
        />
        {mostrarError("nombre")}
      </div>

      <div>
        <label htmlFor="editar-evento-descripcion" className="block text-sm font-medium text-gray-700 mb-2">
          Descripción
        </label>
        <textarea
          name="descripcion"
          id="editar-evento-descripcion"
          aria-invalid={Boolean(errores.descripcion)}
          aria-describedby={errores.descripcion ? "editar-evento-descripcion-error" : undefined}
          value={formulario.descripcion}
          onChange={manejarCambio}
          rows="4"
          className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
        />
        {mostrarError("descripcion")}
      </div>

      <div>
        <label htmlFor="editar-evento-fecha" className="block text-sm font-medium text-gray-700 mb-2">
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
          className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
        />
        {mostrarError("fecha")}
      </div>

      <div>
        <label htmlFor="editar-evento-lugar" className="block text-sm font-medium text-gray-700 mb-2">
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
          className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
        />
        {mostrarError("lugar")}
      </div>

      <div>
        <label htmlFor="editar-evento-cupo" className="block text-sm font-medium text-gray-700 mb-2">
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
          className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
        />
        {mostrarError("cupo")}
      </div>

      {errores.general && (
        <div role="alert" className="bg-red-100 text-red-700 p-4 rounded-lg">
          {errores.general}
        </div>
      )}

      <button
        type="submit"
        disabled={accion !== null}
        className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
      >
        {accion === "PATCH" ? "Guardando cambios..." : "Guardar cambios"}
      </button>

      <button
        type="button"
        onClick={manejarEliminacion}
        disabled={accion !== null}
        className="w-full bg-red-600 text-white py-3 rounded-lg hover:bg-red-700 disabled:opacity-50"
      >
        {accion === "DELETE" ? "Eliminando evento..." : "Eliminar evento"}
      </button>
    </form>
  );
}

export default EditarEvento;
