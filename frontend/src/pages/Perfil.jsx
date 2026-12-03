
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../services/api";
import { useAuth } from "../context/AuthContext";

function Perfil() {
  const { usuario, cargando: cargandoSesion } = useAuth();

  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [formulario, setFormulario] = useState({
    nombre: "",
    correo: "",
    programa: "",
  });

  async function cargarPerfil() {
    try {
      if (!usuario) {
        setError("No hay una sesión iniciada.");
        return;
      }

      const resultado = await apiFetch(
        "/api/asistentes/mi-asistente/"
      );

      setDatos(resultado);

      setFormulario({
        nombre: resultado.nombre || "",
        correo: resultado.correo || "",
        programa: resultado.programa || "",
      });
    } catch (err) {
      if (err.status === 404 && usuario.email) {
        setFormulario({
          nombre: usuario.displayName || "",
          correo: usuario.email,
          programa: "",
        });
        setCreando(true);
      } else {
        setError(err.message || "No se pudo cargar el perfil.");
      }
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    if (!cargandoSesion) {
      cargarPerfil();
    }
  }, [usuario, cargandoSesion]);

  function manejarCambio(e) {
    setFormulario({
      ...formulario,
      [e.target.name]: e.target.value,
    });
  }

  async function guardarCambios(e) {
    e.preventDefault();

    setGuardando(true);
    setError("");
    setMensaje("");

    try {
      const cambios = {
        nombre: formulario.nombre.trim(),
        programa: formulario.programa.trim(),
      };
      const resultado = await apiFetch(
        creando ? "/api/asistentes/" : "/api/asistentes/mi-asistente/",
        {
          method: creando ? "POST" : "PATCH",
          body: JSON.stringify(creando ? { ...cambios, correo: usuario.email } : cambios),
        }
      );

      setDatos(resultado);
      setCreando(false);
      setEditando(false);
      setMensaje(creando ? "Perfil creado correctamente." : "Perfil actualizado correctamente.");
    } catch (err) {
      setError(
        err.data?.correo?.[0] ||
        err.data?.nombre?.[0] ||
        err.data?.programa?.[0] ||
        err.message ||
        "No se pudieron guardar los cambios."
      );
    } finally {
      setGuardando(false);
    }
  }

  const volverAEventos = (
    <Link to="/eventos" className="inline-block mb-4 font-medium text-blue-600 hover:underline">
      Volver a eventos
    </Link>
  );

  if (cargandoSesion || cargando) {
    return (
      <div className="p-8">
        {volverAEventos}
        <p>Cargando perfil...</p>
      </div>
    );
  }

  if (error && !datos && !creando) {
    return (
      <div className="p-8">
        {volverAEventos}
        {usuario?.email && <p>Cuenta de Google: {usuario.email}</p>}
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-md p-8">
        {volverAEventos}

        <h1 className="text-2xl font-bold mb-6">
          {creando ? "Crear mi perfil de asistente" : "Perfil del usuario"}
        </h1>

        {mensaje && (
          <p className="mb-4 bg-green-100 text-green-700 p-3 rounded-lg">
            {mensaje}
          </p>
        )}

        {error && (
          <p className="mb-4 bg-red-100 text-red-700 p-3 rounded-lg">
            {error}
          </p>
        )}

        {creando || editando ? (
          <form onSubmit={guardarCambios}>

            <label className="block font-medium mb-1">
              Nombre completo
            </label>
            <input
              type="text"
              name="nombre"
              value={formulario.nombre}
              onChange={manejarCambio}
              required
              className="w-full border rounded-lg p-3 mb-4"
            />

            <label className="block font-medium mb-1">
              Correo electrónico
            </label>
            <input
              type="email"
              name="correo"
              value={formulario.correo}
              readOnly
              className="w-full border rounded-lg p-3 mb-4"
            />

            <label className="block font-medium mb-1">
              Programa académico
            </label>
            <input
              type="text"
              name="programa"
              value={formulario.programa}
              onChange={manejarCambio}
              required
              className="w-full border rounded-lg p-3 mb-6"
            />

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={guardando}
                className="bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {guardando ? "Guardando..." : creando ? "Crear perfil" : "Guardar cambios"}
              </button>

              {editando && <button
                type="button"
                onClick={() => {
                  setFormulario({
                    nombre: datos.nombre,
                    correo: datos.correo,
                    programa: datos.programa,
                  });
                  setEditando(false);
                  setError("");
                }}
                className="bg-gray-200 px-5 py-2 rounded-lg hover:bg-gray-300"
              >
                Cancelar
              </button>}
            </div>
          </form>
        ) : (
          <>
            <div className="space-y-4">
              <p><strong>ID:</strong> {datos.id}</p>
              <p><strong>Nombre:</strong> {datos.nombre}</p>
              <p><strong>Correo:</strong> {datos.correo}</p>
              <p><strong>Programa:</strong> {datos.programa}</p>
            </div>

            <button
              onClick={() => {
                setEditando(true);
                setMensaje("");
              }}
              className="mt-6 bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700"
            >
              Editar perfil
            </button>
          </>
        )}

      </div>
    </div>
  );
}

export default Perfil;
