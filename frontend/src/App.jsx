
import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import { useAuth } from "./context/AuthContext";
import { AuthProvider } from "./context/AuthProvider";
import RutaProtegida from "./components/RutaProtegida";
import Perfil from "./pages/Perfil";
import Login from "./pages/Login";
import MisInscripciones from "./pages/MisInscripciones";
import CrearEvento from "./pages/CrearEvento";
import EditarEvento from "./pages/EditarEvento";
import InscritosEvento from "./pages/InscritosEvento";
import DetalleEvento from "./pages/DetalleEvento";
import { FilaEvento, FiltrosEventos, PaginacionEventos } from "./components/ListaEventos";
import { apiFetch } from "./services/api";

async function obtenerTodos(endpoint) {
  let siguiente = endpoint;
  const registros = [];

  while (siguiente) {
    const respuesta = await apiFetch(siguiente);
    registros.push(...(respuesta.results || []));

    if (respuesta.next) {
      try {
        const url = new URL(respuesta.next);
        siguiente = `${url.pathname}${url.search}`;
      } catch {
        siguiente = respuesta.next;
      }
    } else {
      siguiente = null;
    }
  }

  return registros;
}

function Inicio() {
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const retornoLogin = { from: { pathname, search, hash } };
  const [parametros, setParametros] = useSearchParams();
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const [errorSesion, setErrorSesion] = useState("");

  const busqueda = parametros.get("search") ?? "";
  const lugar = parametros.get("lugar") ?? "";
  const paginaSolicitada = Number(parametros.get("page"));
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0
    ? paginaSolicitada
    : 1;
  const filtros = new URLSearchParams({ page: String(pagina) });
  if (busqueda.trim()) filtros.set("search", busqueda.trim());
  if (lugar.trim()) filtros.set("lugar", lugar.trim());
  const ruta = `/api/eventos/?${filtros}`;

  const [resultado, setResultado] = useState(null);
  const [actualizacion, setActualizacion] = useState(0);
  const consultaActual =
    resultado?.ruta === ruta && resultado.usuario === usuario &&
    resultado.actualizacion === actualizacion
      ? resultado
      : null;

  const [asistenteExistente, setAsistenteExistente] = useState(null);
  const [eventoSeleccionado, setEventoSeleccionado] = useState(null);
  const [programa, setPrograma] = useState("");
  const [errorPrograma, setErrorPrograma] = useState("");
  const [buscandoAsistente, setBuscandoAsistente] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [tipoMensaje, setTipoMensaje] = useState("");

  useEffect(() => {
    const control = new AbortController();
    const consulta = { ruta, usuario, actualizacion };

    async function cargarEventos() {
      try {
        const datos = await apiFetch(ruta, {
          public: !usuario,
          signal: control.signal,
        });
        if (!control.signal.aborted) {
          setResultado({ ...consulta, datos });
        }
      } catch (err) {
        if (control.signal.aborted) return;

        if (err.status === 404 && pagina > 1) {
          setParametros((actuales) => {
            const siguientes = new URLSearchParams(actuales);
            siguientes.set("page", "1");
            return siguientes;
          }, { replace: true });
          return;
        }

        setResultado({
          ...consulta,
          error: err.message || "No se pudieron cargar los eventos.",
        });
      }
    }

    cargarEventos();

    return () => control.abort();
  }, [ruta, pagina, actualizacion, usuario, setParametros]);

  const datos = consultaActual?.datos;
  const eventos = datos?.results ?? [];
  const error = consultaActual?.error;

  function cambiarFiltro(campo, valor) {
    const siguientes = new URLSearchParams(parametros);
    const nombre = campo === "busqueda" ? "search" : "lugar";
    if (valor) {
      siguientes.set(nombre, valor);
    } else {
      siguientes.delete(nombre);
    }
    siguientes.set("page", "1");
    setParametros(siguientes, { replace: true });
  }

  function cambiarPagina(nuevaPagina) {
    const siguientes = new URLSearchParams(parametros);
    siguientes.set("page", String(nuevaPagina));
    setParametros(siguientes);
  }

  async function salir() {
    if (cerrandoSesion) return;
    setCerrandoSesion(true);
    setErrorSesion("");

    try {
      await cerrarSesion();
    } catch {
      setErrorSesion("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    } finally {
      setCerrandoSesion(false);
    }
  }

  async function abrirInscripcion(evento) {
    if (!usuario) {
      navigate("/login", { state: retornoLogin });
      return;
    }

    setEventoSeleccionado(evento);
    setMensaje("");
    setTipoMensaje("");
    setPrograma("");
    setErrorPrograma("");
    setAsistenteExistente(null);
    setBuscandoAsistente(true);

    try {
      if (!usuario?.email) {
        throw new Error("No se pudo identificar tu correo.");
      }

      const asistentes = await obtenerTodos("/api/asistentes/");

      const encontrado = asistentes.find(
        (asistente) =>
          asistente.correo?.toLowerCase() === usuario.email.toLowerCase()
      );

      setAsistenteExistente(encontrado || null);
    } catch (err) {
      setMensaje(err.message || "No se pudo consultar tu registro.");
      setTipoMensaje("error");
    } finally {
      setBuscandoAsistente(false);
    }
  }

  async function confirmarInscripcion() {
    if (!eventoSeleccionado || procesando || buscandoAsistente) return;

    if (!asistenteExistente && !programa.trim()) {
      setMensaje("");
      setErrorPrograma("Escribe tu programa académico.");
      return;
    }

    setProcesando(true);
    setMensaje("");
    setTipoMensaje("");
    setErrorPrograma("");

    try {
      let asistente = asistenteExistente;

      if (!asistente) {
        asistente = await apiFetch("/api/asistentes/", {
          method: "POST",
          body: JSON.stringify({
            nombre: usuario.displayName || usuario.email,
            correo: usuario.email,
            programa: programa.trim(),
          }),
        });
      }

      const inscripciones = await obtenerTodos("/api/inscripciones/");

      const yaInscrito = inscripciones.some(
        (inscripcion) =>
          Number(inscripcion.evento) === Number(eventoSeleccionado.id) &&
          Number(inscripcion.asistente) === Number(asistente.id)
      );

      if (yaInscrito) {
        throw new Error("Ya estás inscrito en este evento.");
      }

      await apiFetch("/api/inscripciones/", {
        method: "POST",
        body: JSON.stringify({
          evento: eventoSeleccionado.id,
          asistente: asistente.id,
        }),
      });

      setEventoSeleccionado(null);
      setAsistenteExistente(null);
      setPrograma("");

      setMensaje("Tu inscripcion se realizo correctamente.");
      setTipoMensaje("exito");

      setActualizacion((actual) => actual + 1);
    } catch (err) {
      const mensajes = err.data?.programa;
      if (mensajes) {
        setErrorPrograma(Array.isArray(mensajes) ? mensajes.join(" ") : mensajes);
      } else {
        setMensaje(err.message || "No se pudo completar la inscripcion.");
        setTipoMensaje("error");
      }
    } finally {
      setProcesando(false);
    }
  }

  function cerrarModal() {
    if (procesando) return;

    setEventoSeleccionado(null);
    setAsistenteExistente(null);
    setPrograma("");
    setErrorPrograma("");
    setMensaje("");
    setTipoMensaje("");
    setBuscandoAsistente(false);
  }

  return (
    <div className="pagina-maqueta">
      <header className="barra-maqueta">
        <div className="barra-contenido">
          <Link to="/eventos" className="marca-maqueta">Eventos y Talleres UFPS</Link>
          <nav className="acciones-cuenta" aria-label="Cuenta">
            {usuario ? (
              <>
                <Link to="/perfil" className="enlace-perfil" aria-label="Abrir mi perfil">
                  {usuario.photoURL ? (
                    <img className="avatar-maqueta" src={usuario.photoURL} alt="" />
                  ) : (
                    <span className="avatar-maqueta" aria-hidden="true">
                      {(usuario.displayName || usuario.email || "U").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span>{usuario.displayName || usuario.email}</span>
                </Link>
                <Link to="/mis-inscripciones" className="boton-maqueta">Mis inscripciones</Link>
                <button
                  type="button"
                  onClick={salir}
                  disabled={cerrandoSesion}
                  className="boton-maqueta"
                >
                  {cerrandoSesion ? "Cerrando sesión…" : "Salir"}
                </button>
              </>
            ) : (
              <Link to="/login" state={retornoLogin} className="boton-maqueta boton-principal">
                Entrar con Google
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="contenedor-maqueta">
        {errorSesion && (
          <p className="estado-eventos texto-error" role="alert">{errorSesion}</p>
        )}
        <section className="panel-maqueta" aria-labelledby="eventos-titulo">
          <div className="encabezado-panel">
            <h1 id="eventos-titulo">Eventos</h1>
            {usuario && (
              <Link to="/crear-evento" className="boton-maqueta boton-principal">Nuevo evento</Link>
            )}
          </div>
          <FiltrosEventos busqueda={busqueda} lugar={lugar} cambiarFiltro={cambiarFiltro} />

          {mensaje && !eventoSeleccionado && (
            <p className={`estado-eventos ${tipoMensaje === "error" ? "texto-error" : "texto-exito"}`} role="status">
              {mensaje}
            </p>
          )}

          {!consultaActual ? (
            <p className="estado-eventos" role="status">Cargando eventos…</p>
          ) : error ? (
            <div className="estado-eventos">
              <p className="texto-error" role="alert">{error}</p>
              <button className="boton-maqueta" onClick={() => setActualizacion((valor) => valor + 1)}>
                Reintentar
              </button>
            </div>
          ) : (
            <>
              {eventos.length === 0 && (
                <p className="estado-eventos" role="status">
                  {busqueda.trim() || lugar.trim()
                    ? "No se encontraron eventos con esos filtros."
                    : "No hay eventos disponibles."}
                </p>
              )}
              {eventos.map((evento) => (
                <FilaEvento key={evento.id} evento={evento}>
                  <Link
                    to={{ pathname: `/eventos/${evento.id}`, search: parametros.toString() }}
                    className="boton-maqueta"
                  >
                    Ver detalles
                  </Link>
                  <Link to={`/eventos/${evento.id}/inscritos`} className="boton-maqueta">Ver inscritos</Link>
                  {usuario && evento.es_creador && (
                    <Link to={`/eventos/${evento.id}/editar`} className="boton-maqueta">Editar</Link>
                  )}
                  {evento.cupos_disponibles > 0 && (
                    <button
                      onClick={() => abrirInscripcion(evento)}
                      disabled={buscandoAsistente}
                      className="boton-maqueta boton-principal"
                    >
                      Inscribirme
                    </button>
                  )}
                </FilaEvento>
              ))}
              <PaginacionEventos
                pagina={pagina}
                total={datos.count}
                anterior={Boolean(datos.previous)}
                siguiente={Boolean(datos.next)}
                cambiarPagina={cambiarPagina}
              />
            </>
          )}
        </section>
      </main>

      {eventoSeleccionado && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-2xl font-bold text-gray-800">
              Inscripción al evento
            </h2>

            <p className="text-gray-600 mt-2">
              {eventoSeleccionado.nombre}
            </p>

            <p className="text-sm text-gray-500 mt-1">
              Correo: {usuario?.email}
            </p>

            {buscandoAsistente ? (
              <p className="mt-5 text-blue-600">
                Consultando tus datos...
              </p>
            ) : asistenteExistente ? (
              !mensaje && (
                <div className="mt-5 bg-blue-50 text-blue-800 p-4 rounded-lg">
                  Ya tienes un registro como asistente. Utilizaremos tus datos
                  existentes.
                </div>
              )
            ) : (
              <div className="mt-5">
                <label htmlFor="inscripcion-programa" className="block text-sm font-medium text-gray-700 mb-2">
                  Programa académico
                </label>

                <input
                  id="inscripcion-programa"
                  type="text"
                  value={programa}
                  onChange={(e) => {
                    setPrograma(e.target.value);
                    setErrorPrograma("");
                  }}
                  aria-invalid={Boolean(errorPrograma)}
                  aria-describedby={errorPrograma ? "inscripcion-programa-error" : undefined}
                  placeholder="Ej. Ingeniería de Sistemas"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {errorPrograma && (
                  <p id="inscripcion-programa-error" role="alert" className="text-red-600 text-sm mt-1">
                    {errorPrograma}
                  </p>
                )}
              </div>
            )}

            {mensaje && (
              <div
                role={tipoMensaje === "error" ? "alert" : "status"}
                className={`mt-4 p-3 rounded-lg text-sm ${
                  tipoMensaje === "error"
                    ? "bg-red-100 text-red-700"
                    : "bg-green-100 text-green-700"
                }`}
              >
                {mensaje}
              </div>
            )}

            <div className="flex gap-3 mt-6">
              <button
                onClick={cerrarModal}
                disabled={procesando}
                className="flex-1 bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 disabled:opacity-50"
              >
                Cancelar
              </button>

              <button
                onClick={confirmarInscripcion}
                disabled={procesando || buscandoAsistente}
                className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400"
              >
                {buscandoAsistente
                  ? "Consultando..."
                  : procesando
                    ? "Procesando..."
                    : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PaginaNoEncontrada() {
  return (
    <main className="contenedor-maqueta">
      <section className="panel-maqueta space-y-4" aria-labelledby="pagina-no-encontrada">
        <h1 id="pagina-no-encontrada" className="titulo-maqueta">Página no encontrada</h1>
        <p>Revisa la dirección o vuelve a la lista de eventos.</p>
        <Link to="/eventos" className="boton-maqueta boton-principal">Volver a eventos</Link>
      </section>
    </main>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/eventos" replace />} />

          <Route path="/login" element={<Login />} />

          <Route path="/eventos" element={<Inicio />} />

          <Route
            path="/eventos/:id"
            element={<DetalleEvento />}
          />

          <Route
            path="/perfil"
            element={
              <RutaProtegida>
                <Perfil />
              </RutaProtegida>
            }
          />

          <Route
            path="/mis-inscripciones"
            element={
              <RutaProtegida>
                <MisInscripciones />
              </RutaProtegida>
            }
          />

          <Route
            path="/crear-evento"
            element={
              <RutaProtegida>
                <CrearEvento />
              </RutaProtegida>
            }
          />

          <Route
            path="/eventos/:id/editar"
            element={
              <RutaProtegida>
                <EditarEvento />
              </RutaProtegida>
            }
          />

          <Route
            path="/eventos/:id/inscritos"
            element={<InscritosEvento />}
          />
          <Route path="*" element={<PaginaNoEncontrada />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
