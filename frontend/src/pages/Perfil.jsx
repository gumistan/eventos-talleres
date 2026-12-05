
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../services/api";
import { buscarAsistente } from "../services/asistentes";
import { mensajeErrorDeConsulta } from "../services/mensajes";
import MisEventos from "../components/MisEventos";
import { useAuth } from "../context/AuthContext";

const perfilAusente = Symbol("perfil ausente");
const detallePerfilAusente = "Aún no tienes un perfil de asistente con el correo de tu cuenta de Google.";

function Perfil() {
  const { usuario } = useAuth();
  return usuario ? <PerfilAsistente key={usuario.uid} usuario={usuario} /> : null;
}

function PerfilAsistente({ usuario }) {
  const [intento, setIntento] = useState(0);
  const envio = useRef(null);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [creando, setCreando] = useState(false);
  const [correoRegistrado, setCorreoRegistrado] = useState(false);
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
        }).catch((err) => {
          if (err.status === 404 && err.data?.detail === detallePerfilAusente && usuario.email) {
            return perfilAusente;
          }
          throw err;
        });
        if (control.signal.aborted) return;

        if (resultado === perfilAusente) {
          const perfilExistente = await buscarAsistente(usuario.email, control.signal);
          if (control.signal.aborted) return;

          setCorreoRegistrado(Boolean(perfilExistente));
          setCreando(!perfilExistente);
          if (!perfilExistente) {
            setFormulario({
              nombre: usuario.displayName || "",
              correo: usuario.email,
              programa: "",
            });
          }
          return;
        }

        setCorreoRegistrado(false);
        setCreando(false);
        setDatos(resultado);
        setFormulario({
          nombre: resultado.nombre || "",
          correo: resultado.correo || "",
          programa: resultado.programa || "",
        });
      } catch (err) {
        if (control.signal.aborted) return;
        setError(mensajeErrorDeConsulta(err));
      } finally {
        if (!control.signal.aborted) setCargando(false);
      }
    }

    cargarPerfil();
    return () => control.abort();
  }, [intento, usuario]);

  useEffect(() => () => envio.current?.abort(), []);

  function reintentar() {
    setCargando(true);
    setError("");
    setIntento((valor) => valor + 1);
  }

  function manejarCambio(e) {
    const { name, value } = e.target;
    setFormulario((anterior) => ({ ...anterior, [name]: value }));
    setErroresCampos((anterior) => ({ ...anterior, [name]: "" }));
  }

  async function guardarCambios(e) {
    e.preventDefault();
    if (envio.current) return;

    const control = new AbortController();
    envio.current = control;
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
          signal: control.signal,
          body: JSON.stringify(
            creando ? { ...cambios, correo: usuario.email } : cambios
          ),
        }
      );

      if (control.signal.aborted) return;
      setDatos(resultado);
      setCreando(false);
      setEditando(false);

      setMensaje(
        creando
          ? "Perfil creado correctamente."
          : "Perfil actualizado correctamente."
      );
    } catch (err) {
      if (control.signal.aborted) return;
      const campos = {};
      for (const campo of Object.keys(formulario)) {
        const mensajes = err.data?.[campo];
        if (mensajes) {
          campos[campo] = Array.isArray(mensajes) ? mensajes.join(" ") : mensajes;
        }
      }
      if (creando && err.status === 400 && campos.correo && Object.keys(err.data).length === 1) {
        const perfilExistente = await buscarAsistente(usuario.email, control.signal).catch(() => null);
        if (control.signal.aborted) return;
        if (perfilExistente) {
          setCorreoRegistrado(true);
          setCreando(false);
          return;
        }
      }
      setErroresCampos(campos);
      if (err.data?.detail || !Object.keys(campos).length) {
        setError(err.data?.detail || "No se pudieron guardar los cambios. Inténtalo de nuevo.");
      }
    } finally {
      envio.current = null;
      if (!control.signal.aborted) setGuardando(false);
    }
  }

  function mostrarError(campo) {
    return erroresCampos[campo] ? (
      <p id={`perfil-${campo}-error`} role="alert" className="error-campo">
        {erroresCampos[campo]}
      </p>
    ) : null;
  }

  const volverAEventos = (
    <Link
      to="/eventos"
      className="enlace-volver"
    >
      Volver a eventos
    </Link>
  );

  if (cargando) {
    return (
      <main className="contenedor-maqueta">
        <section className="panel-maqueta estado-pantalla" data-estado="carga">
          {volverAEventos}
          <p role="status">Cargando perfil…</p>
        </section>
      </main>
    );
  }

  if (error && !datos && !creando) {
    return (
      <main className="contenedor-maqueta">
        <section className="panel-maqueta estado-pantalla" data-estado="error">
          <h1 className="titulo-maqueta">No se pudo cargar tu perfil</h1>
          <p role="alert">{error}</p>
          <button type="button" className="boton-maqueta" onClick={reintentar}>Reintentar</button>
          {volverAEventos}
        </section>
      </main>
    );
  }

  return (
    <main className="contenedor-maqueta space-y-5">
      <section className="panel-maqueta" aria-labelledby="titulo-perfil">
        {volverAEventos}

        <div className="perfil-identidad">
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
            <h1 id="titulo-perfil" className="titulo-maqueta">
              {creando ? "Crear mi perfil de asistente" : "Mi perfil"}
            </h1>
            <p className="subtitulo-maqueta">
              {usuario?.email}
            </p>
          </div>
        </div>

        {mensaje && (
          <p className="aviso-exito" role="status">
            {mensaje}
          </p>
        )}

        {error && (
          <p role="alert" className="aviso-error">
            {error}
          </p>
        )}

        {correoRegistrado ? (
          <div className="estado-pantalla">
            <p role="status">
              Tu correo ya está asociado a un perfil de asistente. Puedes consultar las inscripciones
              que creaste. Si necesitas actualizar ese perfil, contacta al equipo organizador.
            </p>
            <Link className="boton-maqueta" to="/mis-inscripciones">Ver mis inscripciones</Link>
          </div>
        ) : creando || editando ? (
          <form onSubmit={guardarCambios} className="formulario-maqueta" aria-busy={guardando}>
            {creando && <p>Confirma tu nombre y agrega tu programa académico para crear tu perfil.</p>}
            <div className="campo-formulario">
              <label htmlFor="perfil-nombre">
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
              />
              {mostrarError("nombre")}
            </div>

            <div className="campo-formulario">
              <label htmlFor="perfil-correo">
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
              />
              {mostrarError("correo")}
            </div>

            <div className="campo-formulario">
              <label htmlFor="perfil-programa">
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
              />
              {mostrarError("programa")}
            </div>

            <div className="acciones-evento justify-start">
              <button
                type="submit"
                disabled={guardando}
                className="boton-maqueta boton-principal"
              >
                {guardando
                  ? "Guardando…"
                  : creando
                  ? "Crear perfil"
                  : "Guardar cambios"}
              </button>

              {editando && (
                <button
                  type="button"
                  disabled={guardando}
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
              type="button"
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
      </section>

      <MisEventos />
    </main>
  );
}

export default Perfil;
