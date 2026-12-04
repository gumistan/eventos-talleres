
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../services/api";
import { useAuth } from "../context/AuthContext";

function Perfil() {
  const { usuario, cargando: cargandoSesion } = useAuth();

  const [datos, setDatos] = useState(null);
  const [eventosCreados, setEventosCreados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [cargandoEventos, setCargandoEventos] = useState(true);
  const [errorEventos, setErrorEventos] = useState("");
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

  const nombreUsuario =
    usuario?.displayName || datos?.nombre || "Usuario";

  const iniciales = nombreUsuario
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0].toUpperCase())
    .join("");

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

  async function cargarEventosCreados() {
    try {
      let pagina = 1;
      let hayMasPaginas = true;
      let todosLosEventos = [];

      while (hayMasPaginas) {
        const respuesta = await apiFetch(
          `/api/eventos/?page=${pagina}`
        );

        const eventos = Array.isArray(respuesta)
          ? respuesta
          : respuesta.results || [];

        todosLosEventos = [...todosLosEventos, ...eventos];

        hayMasPaginas =
          !Array.isArray(respuesta) && Boolean(respuesta.next);

        pagina++;
      }

      setEventosCreados(
        todosLosEventos.filter((evento) => evento.es_creador)
      );
    } catch (err) {
      setErrorEventos(
        err.message || "No se pudieron cargar tus eventos."
      );
    } finally {
      setCargandoEventos(false);
    }
  }

  useEffect(() => {
    if (!cargandoSesion && usuario) {
      cargarPerfil();
      cargarEventosCreados();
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
          body: JSON.stringify(
            creando ? { ...cambios, correo: usuario.email } : cambios
          ),
        }
      );

      setDatos(resultado);
      setCreando(false);
      setEditando(false);

      setMensaje(
        creando
          ? "Perfil creado correctamente."
          : "Perfil actualizado correctamente."
      );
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
    <Link
      to="/eventos"
      className="inline-block mb-4 font-medium text-blue-600 hover:underline"
    >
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
      <div className="max-w-3xl mx-auto space-y-6">

        <div className="bg-white rounded-xl shadow-md p-8">
          {volverAEventos}

          <div className="flex items-center gap-4 mb-6">
            {usuario?.photoURL ? (
              <img
                src={usuario.photoURL}
                alt="Foto de perfil"
                className="w-20 h-20 rounded-full object-cover border"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-blue-600 text-white flex items-center justify-center text-2xl font-bold">
                {iniciales}
              </div>
            )}

            <div>
              <h1 className="text-2xl font-bold">
                {creando ? "Crear mi perfil de asistente" : "Mi perfil"}
              </h1>
              <p className="text-gray-500">
                {usuario?.email}
              </p>
            </div>
          </div>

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
                  {guardando
                    ? "Guardando..."
                    : creando
                    ? "Crear perfil"
                    : "Guardar cambios"}
                </button>

                {editando && (
                  <button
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
                  </button>
                )}
              </div>
            </form>
          ) : (
            <>
              <div className="space-y-4">
                <p>
                  <strong>Nombre:</strong> {datos.nombre}
                </p>
                <p>
                  <strong>Correo:</strong> {datos.correo}
                </p>
                <p>
                  <strong>Programa:</strong> {datos.programa}
                </p>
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

        {!creando && (
          <div className="bg-white rounded-xl shadow-md p-8">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">
                Mis eventos creados
              </h2>
              <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
                {eventosCreados.length}
              </span>
            </div>

            {cargandoEventos ? (
              <p className="text-gray-500">Cargando tus eventos...</p>
            ) : errorEventos ? (
              <p className="text-red-600">{errorEventos}</p>
            ) : eventosCreados.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-500 mb-4">
                  Todavía no has creado ningún evento.
                </p>
                <Link
                  to="/crear-evento"
                  className="inline-block bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700"
                >
                  Crear mi primer evento
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {eventosCreados.map((evento) => (
                  <div
                    key={evento.id}
                    className="border rounded-lg p-5"
                  >
                    <h3 className="font-bold text-lg mb-2">
                      {evento.nombre}
                    </h3>

                    {evento.fecha && (
                      <p className="text-sm text-gray-600 mb-1">
                        <strong>Fecha:</strong>{" "}
                        {new Date(evento.fecha).toLocaleString("es-CO")}
                      </p>
                    )}

                    {evento.lugar && (
                      <p className="text-sm text-gray-600 mb-2">
                        <strong>Lugar:</strong> {evento.lugar}
                      </p>
                    )}

                    {evento.descripcion && (
                      <p className="text-gray-700 mb-4">
                        {evento.descripcion}
                      </p>
                    )}

                    <Link
                      to={`/eventos/${evento.id}/editar`}
                      className="inline-block bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm"
                    >
                      Administrar evento
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default Perfil;
