
import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
  useNavigate,
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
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

  const [eventos, setEventos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [lugar, setLugar] = useState("");
  const [pagina, setPagina] = useState(1);
  const [total, setTotal] = useState(0);
  const [haySiguiente, setHaySiguiente] = useState(false);
  const [hayAnterior, setHayAnterior] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [actualizacion, setActualizacion] = useState(0);

  const [asistenteExistente, setAsistenteExistente] = useState(null);
  const [eventoSeleccionado, setEventoSeleccionado] = useState(null);
  const [programa, setPrograma] = useState("");
  const [buscandoAsistente, setBuscandoAsistente] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [tipoMensaje, setTipoMensaje] = useState("");

  useEffect(() => {
    let activo = true;

    async function cargarEventos() {
      try {
        setCargando(true);
        setError("");

        const parametros = new URLSearchParams();
        parametros.set("page", pagina);
        if (lugar.trim()) {
          parametros.set("lugar", lugar.trim());
        }

        const respuesta = await apiFetch(
          `/api/eventos/?${parametros.toString()}`,
          { public: !usuario }
        );

        if (!activo) return;

        const ahora = new Date();
        setEventos((respuesta.results || []).filter((evento) => new Date(evento.fecha) >= ahora));
        setTotal(respuesta.count || 0);
        setHaySiguiente(Boolean(respuesta.next));
        setHayAnterior(Boolean(respuesta.previous));
      } catch (err) {
        if (activo) {
          setError(err.message || "No se pudieron cargar los eventos.");
        }
      } finally {
        if (activo) {
          setCargando(false);
        }
      }
    }

    cargarEventos();

    return () => {
      activo = false;
    };
  }, [pagina, lugar, actualizacion, usuario]);

  const eventosFiltrados = eventos.filter((evento) => {
    const texto = busqueda.toLowerCase();
    return (
      (evento.nombre || "").toLowerCase().includes(texto) ||
      (evento.descripcion || "").toLowerCase().includes(texto)
    );
  });

  function cambiarFiltro(campo, valor) {
    const actualizar = { busqueda: setBusqueda, lugar: setLugar };
    actualizar[campo](valor);
    setPagina(1);
  }

  async function abrirInscripcion(evento) {
    if (!usuario) {
      navigate("/login");
      return;
    }

    setEventoSeleccionado(evento);
    setMensaje("");
    setTipoMensaje("");
    setPrograma("");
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
      setMensaje("Escribe tu programa academico.");
      setTipoMensaje("error");
      return;
    }

    setProcesando(true);
    setMensaje("");
    setTipoMensaje("");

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
      setMensaje(err.message || "No se pudo completar la inscripcion.");
      setTipoMensaje("error");
    } finally {
      setProcesando(false);
    }
  }

  function cerrarModal() {
    if (procesando) return;

    setEventoSeleccionado(null);
    setAsistenteExistente(null);
    setPrograma("");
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
                <button type="button" onClick={cerrarSesion} className="boton-maqueta">Salir</button>
              </>
            ) : (
              <Link to="/login" className="boton-maqueta boton-principal">Entrar con Google</Link>
            )}
          </nav>
        </div>
      </header>

      <main className="contenedor-maqueta">
        <section className="panel-maqueta" aria-labelledby="eventos-titulo">
          <div className="encabezado-panel">
            <h1 id="eventos-titulo">Próximos eventos</h1>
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

          {cargando ? (
            <p className="estado-eventos" role="status">Cargando eventos…</p>
          ) : error ? (
            <div className="estado-eventos">
              <p className="texto-error" role="alert">{error}</p>
              <button className="boton-maqueta" onClick={() => setActualizacion((valor) => valor + 1)}>
                Reintentar
              </button>
            </div>
          ) : eventosFiltrados.length === 0 ? (
            <p className="estado-eventos" role="status">
              {busqueda.trim() || lugar.trim()
                ? "No se encontraron eventos con esos filtros."
                : "No hay próximos eventos disponibles."}
            </p>
          ) : (
            <>
              {eventosFiltrados.map((evento) => (
                <FilaEvento key={evento.id} evento={evento}>
                  <Link to={`/eventos/${evento.id}`} className="boton-maqueta">Ver detalles</Link>
                  {usuario && evento.es_creador && (
                    <>
                      <Link to={`/eventos/${evento.id}/editar`} className="boton-maqueta">Editar</Link>
                      <Link to={`/eventos/${evento.id}/inscritos`} className="boton-maqueta">Ver inscritos</Link>
                    </>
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
                total={total}
                anterior={hayAnterior}
                siguiente={haySiguiente}
                cambiarPagina={setPagina}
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
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Programa académico
                </label>

                <input
                  type="text"
                  value={programa}
                  onChange={(e) => setPrograma(e.target.value)}
                  placeholder="Ej. Ingeniería de Sistemas"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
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
            element={
              <RutaProtegida>
                <InscritosEvento />
              </RutaProtegida>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
