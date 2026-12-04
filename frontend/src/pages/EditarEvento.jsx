
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../services/api";

function EditarEvento() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [formulario, setFormulario] = useState({
    nombre: "",
    descripcion: "",
    fecha: "",
    lugar: "",
    cupo: "",
  });

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [errores, setErrores] = useState({});

  useEffect(() => {
    let activo = true;

    async function cargarEvento() {
      try {
        const evento = await apiFetch(`/api/eventos/${id}/`);

        const fechaLocal = new Date(evento.fecha);
        const fecha = new Date(
          fechaLocal.getTime() -
            fechaLocal.getTimezoneOffset() * 60000
        )
          .toISOString()
          .slice(0, 16);

        if (activo) {
          setFormulario({
            nombre: evento.nombre || "",
            descripcion: evento.descripcion || "",
            fecha,
            lugar: evento.lugar || "",
            cupo: String(evento.cupo || ""),
          });
        }
      } catch (err) {
        if (activo) {
          setErrores({
            general: err.message || "No se pudo cargar el evento.",
          });
        }
      } finally {
        if (activo) {
          setCargando(false);
        }
      }
    }

    cargarEvento();

    return () => {
      activo = false;
    };
  }, [id]);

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

    if (fechaEvento <= new Date()) {
      setErrores({
        fecha: "La fecha del evento debe ser futura.",
      });
      return;
    }

    try {
      setGuardando(true);

      await apiFetch(`/api/eventos/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          ...formulario,
          cupo: Number(formulario.cupo),
          fecha: fechaEvento.toISOString(),
        }),
      });

      navigate("/eventos");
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
          } else if (
            campo === "detail" ||
            campo === "non_field_errors"
          ) {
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
            : {
                general:
                  err.message || "No se pudo actualizar el evento.",
              }
        );
      } else {
        setErrores({
          general:
            err.message || "No se pudo actualizar el evento.",
        });
      }
    } finally {
      setGuardando(false);
    }
  }

  async function manejarEliminacion() {
    const confirmar = window.confirm(
      "¿Estás seguro de que deseas eliminar este evento? Esta acción no se puede deshacer."
    );

    if (!confirmar) return;

    setErrores({});

    try {
      setEliminando(true);

      await apiFetch(`/api/eventos/${id}/`, {
        method: "DELETE",
      });

      navigate("/eventos");
    } catch (err) {
      if (err.status === 409) {
        setErrores({
          general:
            "No se puede eliminar este evento porque ya tiene inscripciones.",
        });
      } else {
        setErrores({
          general:
            err.message || "No se pudo eliminar el evento.",
        });
      }
    } finally {
      setEliminando(false);
    }
  }

  function mostrarError(campo) {
    return errores[campo] ? (
      <p className="text-red-600 text-sm mt-1">
        {errores[campo]}
      </p>
    ) : null;
  }

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-gray-600">Cargando evento...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-6 py-5 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-800">
            Editar evento
          </h1>

          <Link
            to="/eventos"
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
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Nombre del evento
            </label>
            <input
              type="text"
              name="nombre"
              value={formulario.nombre}
              onChange={manejarCambio}
              required
              maxLength={120}
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("nombre")}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Descripción
            </label>
            <textarea
              name="descripcion"
              value={formulario.descripcion}
              onChange={manejarCambio}
              rows="4"
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("descripcion")}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Fecha y hora
            </label>
            <input
              type="datetime-local"
              name="fecha"
              value={formulario.fecha}
              onChange={manejarCambio}
              required
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("fecha")}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Lugar
            </label>
            <input
              type="text"
              name="lugar"
              value={formulario.lugar}
              onChange={manejarCambio}
              required
              maxLength={120}
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("lugar")}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Cupo
            </label>
            <input
              type="number"
              name="cupo"
              value={formulario.cupo}
              onChange={manejarCambio}
              min="1"
              required
              className="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {mostrarError("cupo")}
          </div>

          {errores.general && (
            <div className="bg-red-100 text-red-700 p-4 rounded-lg">
              {errores.general}
            </div>
          )}

          <button
            type="submit"
            disabled={guardando || eliminando}
            className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {guardando ? "Guardando cambios..." : "Guardar cambios"}
          </button>

          <button
            type="button"
            onClick={manejarEliminacion}
            disabled={guardando || eliminando}
            className="w-full bg-red-600 text-white py-3 rounded-lg hover:bg-red-700 disabled:opacity-50"
          >
            {eliminando ? "Eliminando evento..." : "Eliminar evento"}
          </button>
        </form>
      </main>
    </div>
  );
}

export default EditarEvento;
