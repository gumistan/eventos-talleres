
import { useState } from "react";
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

  const [cargando, setCargando] = useState(false);
  const [errores, setErrores] = useState({});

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

    try {
      setCargando(true);

      await apiFetch("/api/eventos/", {
        method: "POST",
        body: JSON.stringify({
          ...formulario,
          cupo: Number(formulario.cupo),
          fecha: fechaEvento.toISOString(),
        }),
      });

      navigate(lista);
    } catch (err) {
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
            : { general: err.message || "No se pudo crear el evento." }
        );
      } else {
        setErrores({
          general: err.message || "No se pudo crear el evento.",
        });
      }
    } finally {
      setCargando(false);
    }
  }

  function mostrarError(campo) {
    return errores[campo] ? (
      <p id={`crear-evento-${campo}-error`} role="alert" className="text-red-600 text-sm mt-1">
        {errores[campo]}
      </p>
    ) : null;
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-6 py-5 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-800">
            Crear evento
          </h1>

          <Link
            to={lista}
            className="text-blue-600 hover:text-blue-800"
          >
            Volver a eventos
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        <form
          onSubmit={manejarEnvio}
          className="bg-white rounded-xl shadow p-6 space-y-5"
        >
          <div>
            <label htmlFor="crear-evento-nombre" className="block text-sm font-medium text-gray-700 mb-2">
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
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("nombre")}
          </div>

          <div>
            <label htmlFor="crear-evento-descripcion" className="block text-sm font-medium text-gray-700 mb-2">
              Descripción
            </label>
            <textarea
              name="descripcion"
              id="crear-evento-descripcion"
              aria-invalid={Boolean(errores.descripcion)}
              aria-describedby={errores.descripcion ? "crear-evento-descripcion-error" : undefined}
              value={formulario.descripcion}
              onChange={manejarCambio}
              rows="4"
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("descripcion")}
          </div>

          <div>
            <label htmlFor="crear-evento-fecha" className="block text-sm font-medium text-gray-700 mb-2">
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
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("fecha")}
          </div>

          <div>
            <label htmlFor="crear-evento-lugar" className="block text-sm font-medium text-gray-700 mb-2">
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
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("lugar")}
          </div>

          <div>
            <label htmlFor="crear-evento-cupo" className="block text-sm font-medium text-gray-700 mb-2">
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
            disabled={cargando}
            className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {cargando ? "Publicando..." : "Publicar evento"}
          </button>
        </form>
      </main>
    </div>
  );
}

export default CrearEvento;
