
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

  const [eventoSeleccionado, setEventoSeleccionado] = useState(null);
  const [asistenteExistente, setAsistenteExistente] = useState(null);
  const [programa, setPrograma] = useState("");
  const [buscandoAsistente, setBuscandoAsistente] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [tipoMensaje, setTipoMensaje] = useState("");

  const [eventoDetalles, setEventoDetalles] = useState(null);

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
          { public: true }
        );

        if (!activo) return;

        const eventosFuturos = (respuesta.results || []).filter(
          (evento) => new Date(evento.fecha) >= new Date()
        );

        setEventos(eventosFuturos);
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
  }, [pagina, lugar, actualizacion]);

  function formatearFecha(fecha) {
    return new Date(fecha).toLocaleString("es-CO", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  const eventosFiltrados = eventos.filter((evento) => {
    const texto = busqueda.toLowerCase();

    return (
      (evento.nombre || "").toLowerCase().includes(texto) ||
      (evento.descripcion || "").toLowerCase().includes(texto)
    );
  });

  function abrirDetalles(evento) {
    setEventoDetalles(evento);
  }

  function cerrarDetalles() {
    setEventoDetalles(null);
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
        throw new Error("Ya estas inscrito en este evento.");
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
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">
              Eventos y Talleres UFPS
            </h1>

            <p className="text-gray-500 mt-1">
              {usuario
                ? `Bienvenido, ${usuario.displayName || usuario.email}`
                : "Explora los próximos eventos de la UFPS"}
            </p>
          </div>

          <div className="flex items-center gap-4 flex-wrap justify-center">
            {usuario ? (
              <>
                <Link
                  to="/perfil"
                  className="text-blue-600 font-medium hover:underline"
                >
                  Mi perfil
                </Link>

                <Link
                  to="/mis-inscripciones"
                  className="text-blue-600 font-medium hover:underline"
                >
                  Mis inscripciones
                </Link>

                <Link
                  to="/crear-evento"
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium"
                >
                  Crear evento
                </Link>

                {usuario.photoURL && (
                  <img
                    src={usuario.photoURL}
                    alt="Foto de perfil"
                    className="w-11 h-11 rounded-full"
                  />
                )}

                <button
                  onClick={cerrarSesion}
                  className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
                >
                  Cerrar sesión
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium"
              >
                Iniciar sesión
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold text-gray-800">
            Próximos eventos
          </h2>

          <p className="text-gray-600 mt-2">
            Explora los eventos y talleres disponibles en la UFPS.
          </p>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              placeholder="Buscar por nombre o descripción..."
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPagina(1);
              }}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            <input
              type="text"
              placeholder="Filtrar por lugar exacto..."
              value={lugar}
              onChange={(e) => {
                setLugar(e.target.value);
                setPagina(1);
              }}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <p className="text-sm text-gray-500 mt-2">
            Total de eventos registrados: {total}
          </p>
        </div>

        {mensaje && !eventoSeleccionado && (
          <div
            className={`mb-6 p-4 rounded-lg ${
              tipoMensaje === "error"
                ? "bg-red-100 text-red-700"
                : "bg-green-100 text-green-700"
            }`}
          >
            {mensaje}
          </div>
        )}

        {cargando && (
          <div className="bg-white p-8 rounded-xl shadow text-center">
            <p className="text-gray-600">Cargando eventos...</p>
          </div>
        )}

        {!cargando && error && (
          <div className="bg-red-100 text-red-700 p-5 rounded-xl">
            {error}
          </div>
        )}

        {!cargando && !error && eventosFiltrados.length === 0 && (
          <div className="bg-white p-8 rounded-xl shadow text-center">
            {busqueda || lugar
              ? "No se encontraron eventos con esos filtros."
              : "No hay próximos eventos disponibles."}
          </div>
        )}

        {!cargando && !error && eventosFiltrados.length > 0 && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {eventosFiltrados.map((evento) => (
                <article
                  key={evento.id}
                  className="bg-white rounded-xl shadow p-6 flex flex-col"
                >
                  <h3 className="text-xl font-bold text-gray-800">
                    {evento.nombre}
                  </h3>

                  <p className="text-gray-600 mt-3 flex-grow">
                    {evento.descripcion}
                  </p>

                  <div className="border-t mt-5 pt-4 space-y-3">
                    <p className="text-sm text-gray-600">
                      <strong>Fecha:</strong> {formatearFecha(evento.fecha)}
                    </p>

                    <p className="text-sm text-gray-600">
                      <strong>Lugar:</strong> {evento.lugar}
                    </p>

                    <p className="text-sm text-gray-600">
                      <strong>Cupos disponibles:</strong>{" "}
                      {evento.cupos_disponibles} de {evento.cupo}
                    </p>

                    {evento.cupos_disponibles > 0 ? (
                      <span className="inline-block bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
                        Cupos disponibles
                      </span>
                    ) : (
                      <span className="inline-block bg-red-100 text-red-700 px-3 py-1 rounded-full text-sm">
                        Sin cupos
                      </span>
                    )}

                    <button
                      onClick={() => abrirDetalles(evento)}
                      className="w-full border border-blue-600 text-blue-600 px-4 py-2 rounded-lg hover:bg-blue-50"
                    >
                      Ver detalles
                    </button>

                    {usuario && evento.es_creador && (
                      <>
                        <button
                          onClick={() =>
                            navigate(`/eventos/${evento.id}/editar`)
                          }
                          className="w-full bg-amber-500 text-white px-4 py-2 rounded-lg hover:bg-amber-600"
                        >
                          Editar evento
                        </button>

                        <button
                          onClick={() =>
                            navigate(`/eventos/${evento.id}/inscritos`)
                          }
                          className="w-full bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700"
                        >
                          Ver inscritos
                        </button>
                      </>
                    )}

                    {evento.cupos_disponibles > 0 && (
                      <button
                        onClick={() => abrirInscripcion(evento)}
                        disabled={buscandoAsistente}
                        className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400"
                      >
                        {buscandoAsistente ? "Consultando..." : "Inscribirme"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <div className="flex justify-center items-center gap-5 mt-10">
              <button
                onClick={() => setPagina((actual) => actual - 1)}
                disabled={!hayAnterior}
                className="bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
              >
                Anterior
              </button>

              <span className="font-medium text-gray-700">
                Página {pagina}
              </span>

              <button
                onClick={() => setPagina((actual) => actual + 1)}
                disabled={!haySiguiente}
                className="bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
              >
                Siguiente
              </button>
            </div>
          </>
        )}
      </main>

      {eventoDetalles && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={cerrarDetalles}
        >
          <div
            className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start gap-4">
              <h2 className="text-2xl font-bold text-gray-800">
                {eventoDetalles.nombre}
              </h2>

              <button
                onClick={cerrarDetalles}
                className="text-gray-500 hover:text-gray-800 text-2xl"
                aria-label="Cerrar detalles"
              >
                &times;
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <h3 className="font-semibold text-gray-700">Descripción</h3>
                <p className="text-gray-600 mt-1 whitespace-pre-line">
                  {eventoDetalles.descripcion || "Sin descripción disponible."}
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-700">Fecha y hora</h3>
                <p className="text-gray-600 mt-1">
                  {formatearFecha(eventoDetalles.fecha)}
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-700">Lugar</h3>
                <p className="text-gray-600 mt-1">
                  {eventoDetalles.lugar || "No especificado"}
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-700">Cupos</h3>
                <p className="text-gray-600 mt-1">
                  {eventoDetalles.cupos_disponibles} disponibles de{" "}
                  {eventoDetalles.cupo}
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-700">Organizador</h3>
                <p className="text-gray-600 mt-1">
                  {eventoDetalles.creado_por_nombre || "No especificado"}
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <button
                onClick={cerrarDetalles}
                className="flex-1 bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300"
              >
                Cerrar
              </button>

              {eventoDetalles.cupos_disponibles > 0 && (
                <button
                  onClick={() => {
                    const evento = eventoDetalles;
                    cerrarDetalles();
                    abrirInscripcion(evento);
                  }}
                  className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
                >
                  Inscribirme
                </button>
              )}
            </div>
          </div>
        </div>
      )}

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
              <div className="mt-5 bg-blue-50 text-blue-800 p-4 rounded-lg">
                Ya tienes un registro como asistente. Utilizaremos tus datos
                existentes.
              </div>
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
