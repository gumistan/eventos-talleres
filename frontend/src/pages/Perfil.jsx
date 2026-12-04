
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../services/api";
import MisEventos from "../components/MisEventos";
import { useAuth } from "../context/AuthContext";

function Perfil() {
  const { usuario } = useAuth();
  return usuario ? <PerfilAsistente key={usuario.uid} usuario={usuario} /> : null;
}

function PerfilAsistente({ usuario }) {
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [erroresCampos, setErroresCampos] = useState({});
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

  useEffect(() => {
    const control = new AbortController();

    async function cargarPerfil() {
      try {
        const resultado = await apiFetch("/api/asistentes/mi-asistente/", {
          signal: control.signal,
        });
        if (control.signal.aborted) return;

        setDatos(resultado);
        setFormulario({
          nombre: resultado.nombre || "",
          correo: resultado.correo || "",
          programa: resultado.programa || "",
        });
      } catch (err) {
        if (control.signal.aborted) return;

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
        if (!control.signal.aborted) setCargando(false);
      }
    }

    cargarPerfil();
    return () => control.abort();
  }, [usuario]);

  function manejarCambio(e) {
    const { name, value } = e.target;
    setFormulario((anterior) => ({ ...anterior, [name]: value }));
    setErroresCampos((anterior) => ({ ...anterior, [name]: "" }));
  }

  async function guardarCambios(e) {
    e.preventDefault();

    setGuardando(true);
    setError("");
    setErroresCampos({});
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
      const campos = {};
      for (const campo of Object.keys(formulario)) {
        const mensajes = err.data?.[campo];
        if (mensajes) {
          campos[campo] = Array.isArray(mensajes) ? mensajes.join(" ") : mensajes;
        }
      }
      setErroresCampos(campos);
      if (err.data?.detail || !Object.keys(campos).length) {
        setError(err.data?.detail || err.message || "No se pudieron guardar los cambios.");
      }
    } finally {
      setGuardando(false);
    }
  }

  function mostrarError(campo) {
    return erroresCampos[campo] ? (
      <p id={`perfil-${campo}-error`} role="alert" className="text-red-600 text-sm mt-1">
        {erroresCampos[campo]}
      </p>
    ) : null;
  }

  const volverAEventos = (
    <Link
      to="/eventos"
      className="boton-maqueta mb-5"
    >
      Volver a eventos
    </Link>
  );

  if (cargando) {
    return (
      <div className="p-8">
        {volverAEventos}
        <p role="status">Cargando perfil...</p>
      </div>
    );
  }

  if (error && !datos && !creando) {
    return (
      <div className="p-8">
        {volverAEventos}
        {usuario?.email && <p>Cuenta de Google: {usuario.email}</p>}
        <p role="alert" className="text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="pagina-maqueta">
      <div className="contenedor-maqueta space-y-5">

        <div className="panel-maqueta">
          {volverAEventos}

          <div className="flex items-center gap-4 mb-6">
            {usuario?.photoURL ? (
              <img
                src={usuario.photoURL}
                alt="Foto de perfil"
                className="avatar-maqueta avatar-perfil"
              />
            ) : (
              <div className="avatar-maqueta avatar-perfil">
                {iniciales}
              </div>
            )}

            <div>
              <h1 className="titulo-maqueta">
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
            <p role="alert" className="mb-4 bg-red-100 text-red-700 p-3 rounded-lg">
              {error}
            </p>
          )}

          {creando || editando ? (
            <form onSubmit={guardarCambios}>
              <div className="mb-4">
                <label htmlFor="perfil-nombre" className="block font-medium mb-1">
                  Nombre completo
                </label>
                <input
                  id="perfil-nombre"
                  type="text"
                  name="nombre"
                  value={formulario.nombre}
                  onChange={manejarCambio}
                  required
                  aria-invalid={Boolean(erroresCampos.nombre)}
                  aria-describedby={erroresCampos.nombre ? "perfil-nombre-error" : undefined}
                  className="w-full border rounded-lg p-3"
                />
                {mostrarError("nombre")}
              </div>

              <div className="mb-4">
                <label htmlFor="perfil-correo" className="block font-medium mb-1">
                  Correo electrónico
                </label>
                <input
                  id="perfil-correo"
                  type="email"
                  name="correo"
                  value={formulario.correo}
                  readOnly
                  aria-invalid={Boolean(erroresCampos.correo)}
                  aria-describedby={erroresCampos.correo ? "perfil-correo-error" : undefined}
                  className="w-full border rounded-lg p-3"
                />
                {mostrarError("correo")}
              </div>

              <div className="mb-6">
                <label htmlFor="perfil-programa" className="block font-medium mb-1">
                  Programa académico
                </label>
                <input
                  id="perfil-programa"
                  type="text"
                  name="programa"
                  value={formulario.programa}
                  onChange={manejarCambio}
                  required
                  aria-invalid={Boolean(erroresCampos.programa)}
                  aria-describedby={erroresCampos.programa ? "perfil-programa-error" : undefined}
                  className="w-full border rounded-lg p-3"
                />
                {mostrarError("programa")}
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={guardando}
                  className="boton-maqueta boton-principal"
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
                      setErroresCampos({});
                    }}
                    className="boton-maqueta"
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
                className="boton-maqueta mt-6"
              >
                Editar perfil
              </button>
            </>
          )}
        </div>

        <MisEventos />
      </div>
    </div>
  );
}

export default Perfil;
