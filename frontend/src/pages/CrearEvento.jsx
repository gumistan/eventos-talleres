
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../services/api";

function CrearEvento() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const lista = { pathname: "/eventos", search };

  const [formulario, setFormulario] = useState({
    nombre: "",
    descripcion: "",
    fecha: "",
    lugar: "",
    cupo: "",
  });

  const solicitud = useRef(null);
  const [cargando, setCargando] = useState(false);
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

  async function manejarEnvio(e) {
    e.preventDefault();
    if (solicitud.current) return;
    setErrores({});

    if (Number(formulario.cupo) < 1) {
      setErrores({ cupo: "El cupo debe ser al menos 1." });
      return;
    }

    const fechaEvento = new Date(formulario.fecha);

    if (Number.isNaN(fechaEvento.getTime())) {
      setErrores({ fecha: "Ingresa una fecha válida." });
      return;
    }

    if (fechaEvento <= new Date()) {
      setErrores({ fecha: "La fecha del evento debe ser futura." });
      return;
    }

    const control = new AbortController();
    solicitud.current = control;
    setCargando(true);

    try {

      await apiFetch("/api/eventos/", {
        method: "POST",
        signal: control.signal,
        body: JSON.stringify({
          ...formulario,
          cupo: Number(formulario.cupo),
          fecha: fechaEvento.toISOString(),
        }),
      });

      if (!control.signal.aborted) navigate(lista);
    } catch (err) {
      if (control.signal.aborted) return;
      if (err.status === 401) {
        setErrores({ general: "Sal y vuelve a entrar con Google para crear el evento." });
        return;
      }
      const datos = err.data;

      if (datos && typeof datos === "object" && !Array.isArray(datos)) {
        const erroresCampos = {};

        Object.entries(datos).forEach(([campo, mensajes]) => {
          const mensaje = Array.isArray(mensajes)
            ? mensajes.join(", ")
            : String(mensajes);

          if (campo in formulario) {
            erroresCampos[campo] = mensaje;
          } else if (campo === "detail" || campo === "non_field_errors") {
            erroresCampos.general = mensaje;
          } else {
            erroresCampos.general = erroresCampos.general
              ? `${erroresCampos.general} ${mensaje}`
              : mensaje;
          }
        });

        setErrores(
          Object.keys(erroresCampos).length > 0
            ? erroresCampos
            : { general: "No se pudo crear el evento. Inténtalo de nuevo." }
        );
      } else {
        setErrores({
          general: "No se pudo crear el evento. Inténtalo de nuevo.",
        });
      }
    } finally {
      solicitud.current = null;
      if (!control.signal.aborted) setCargando(false);
    }
  }

  function mostrarError(campo) {
    return errores[campo] ? (
      <p id={`crear-evento-${campo}-error`} role="alert" className="error-campo">
        {errores[campo]}
      </p>
    ) : null;
  }

  return (
    <main className="contenedor-maqueta">
      <section className="panel-maqueta" aria-labelledby="titulo-crear-evento">
        <div className="encabezado-panel">
          <h1 id="titulo-crear-evento">Crear evento</h1>
          <Link to={lista} className="enlace-volver">Volver a eventos</Link>
        </div>
        <form
          onSubmit={manejarEnvio}
          aria-busy={cargando}
          className="formulario-maqueta"
        >
          <div className="campo-formulario">
            <label htmlFor="crear-evento-nombre">
              Nombre del evento
            </label>
            <input
              type="text"
              name="nombre"
              id="crear-evento-nombre"
              aria-invalid={Boolean(errores.nombre)}
              aria-describedby={errores.nombre ? "crear-evento-nombre-error" : undefined}
              value={formulario.nombre}
              onChange={manejarCambio}
              required
              maxLength={120}
            />
            {mostrarError("nombre")}
          </div>

          <div className="campo-formulario">
            <label htmlFor="crear-evento-descripcion">
              Descripción
            </label>
            <textarea
              name="descripcion"
              id="crear-evento-descripcion"
              aria-invalid={Boolean(errores.descripcion)}
              aria-describedby={errores.descripcion ? "crear-evento-descripcion-error" : undefined}
              value={formulario.descripcion}
              onChange={manejarCambio}
              rows="3"
            />
            {mostrarError("descripcion")}
          </div>

          <div className="campos-en-linea">
            <div className="campo-formulario">
              <label htmlFor="crear-evento-fecha">
                Fecha y hora
              </label>
              <input
                type="datetime-local"
                name="fecha"
                id="crear-evento-fecha"
                aria-invalid={Boolean(errores.fecha)}
                aria-describedby={errores.fecha ? "crear-evento-fecha-error" : undefined}
                value={formulario.fecha}
                onChange={manejarCambio}
                required
              />
              {mostrarError("fecha")}
            </div>

            <div className="campo-formulario">
              <label htmlFor="crear-evento-lugar">
                Lugar
              </label>
              <input
                type="text"
                name="lugar"
                id="crear-evento-lugar"
                aria-invalid={Boolean(errores.lugar)}
                aria-describedby={errores.lugar ? "crear-evento-lugar-error" : undefined}
                value={formulario.lugar}
                onChange={manejarCambio}
                required
                maxLength={120}
              />
              {mostrarError("lugar")}
            </div>
          </div>

          <div className="campo-formulario campo-cupo">
            <label htmlFor="crear-evento-cupo">
              Cupo
            </label>
            <input
              type="number"
              name="cupo"
              id="crear-evento-cupo"
              aria-invalid={Boolean(errores.cupo)}
              aria-describedby={errores.cupo ? "crear-evento-cupo-error" : undefined}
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

          <button
            type="submit"
            disabled={cargando}
            className="boton-maqueta boton-principal boton-formulario"
          >
            {cargando ? "Publicando…" : "Publicar evento"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default CrearEvento;
