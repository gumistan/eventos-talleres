
import { useEffect, useRef, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
  useLocation,
  useSearchParams,
} from "react-router-dom";

import { useAuth } from "./context/AuthContext";
import { AuthProvider } from "./context/AuthProvider";
import Encabezado from "./components/Encabezado";
import InscripcionEvento from "./components/InscripcionEvento";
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

const nombresFiltros = {
  busqueda: "search",
  lugar: "lugar",
  orden: "ordering",
  desde: "fecha__date__gte",
  hasta: "fecha__date__lte",
};

function Inicio() {
  const { usuario, cargando: cargandoSesion } = useAuth();
  const { search } = useLocation();
  const [parametros, setParametros] = useSearchParams();
  const filtros = {
    busqueda: parametros.get(nombresFiltros.busqueda) ?? "",
    lugar: parametros.get(nombresFiltros.lugar) ?? "",
    orden: parametros.get(nombresFiltros.orden) || "fecha",
    desde: parametros.get(nombresFiltros.desde) ?? "",
    hasta: parametros.get(nombresFiltros.hasta) ?? "",
  };
  const errorFechas = filtros.desde && filtros.hasta && filtros.desde > filtros.hasta
    ? "La fecha final debe ser igual o posterior a la fecha inicial."
    : "";
  const hayFiltros = filtros.orden !== "fecha" ||
    [filtros.busqueda.trim(), filtros.lugar.trim(), filtros.desde, filtros.hasta].some(Boolean);
  const paginaSolicitada = Number(parametros.get("page"));
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0
    ? paginaSolicitada
    : 1;

  const consulta = new URLSearchParams({ page: String(pagina) });
  for (const [campo, nombre] of Object.entries(nombresFiltros)) {
    const valor = filtros[campo].trim();
    if (valor && (campo !== "orden" || valor !== "fecha")) consulta.set(nombre, valor);
  }
  const ruta = `/api/eventos/?${consulta}`;

  const [resultado, setResultado] = useState(null);
  const [actualizacion, setActualizacion] = useState(0);
  const [inscripcionConfirmada, setInscripcionConfirmada] = useState(null);
  const avisoInscripcion = useRef(null);
  const consultaActual =
    resultado?.ruta === ruta && resultado.usuario === usuario &&
    resultado.actualizacion === actualizacion
      ? resultado
      : null;

  useEffect(() => {
    if (errorFechas) return;
    const control = new AbortController();
    const solicitud = { ruta, usuario, actualizacion };

    async function cargarEventos() {
      try {
        const datos = await apiFetch(ruta, {
          public: !usuario,
          signal: control.signal,
        });
        if (!control.signal.aborted) {
          setResultado({ ...solicitud, datos });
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
          ...solicitud,
          error: err.data?.detail || "No se pudieron cargar los eventos. Inténtalo de nuevo.",
        });
      }
    }

    cargarEventos();

    return () => control.abort();
  }, [ruta, pagina, actualizacion, usuario, errorFechas, setParametros]);

  useEffect(() => {
    if (usuario && inscripcionConfirmada?.usuario === usuario) avisoInscripcion.current?.focus();
  }, [inscripcionConfirmada, usuario]);

  const datos = consultaActual?.datos;
  const eventos = datos?.results ?? [];
  const error = consultaActual?.error;

  function cambiarFiltro(campo, valor) {
    const siguientes = new URLSearchParams(parametros);
    const nombre = nombresFiltros[campo];
    if (valor && (campo !== "orden" || valor !== "fecha")) {
      siguientes.set(nombre, valor);
    } else {
      siguientes.delete(nombre);
    }
    siguientes.set("page", "1");
    setParametros(siguientes, { replace: true });
  }

  function limpiarFiltros() {
    const siguientes = new URLSearchParams(parametros);
    Object.values(nombresFiltros).forEach((nombre) => siguientes.delete(nombre));
    siguientes.set("page", "1");
    setParametros(siguientes, { replace: true });
  }

  function cambiarPagina(nuevaPagina) {
    const siguientes = new URLSearchParams(parametros);
    siguientes.set("page", String(nuevaPagina));
    setParametros(siguientes);
  }

  function confirmarInscripcion() {
    setInscripcionConfirmada({ usuario });
    setActualizacion((valor) => valor + 1);
  }

  return (
    <main className="contenedor-maqueta">
      <section className="hero-eventos" aria-labelledby="eventos-titulo">
        <h1 id="eventos-titulo">Eventos y Talleres UFPS</h1>
        <FiltrosEventos
          {...filtros}
          errorFechas={errorFechas}
          cambiarFiltro={cambiarFiltro}
          limpiarFiltros={hayFiltros ? limpiarFiltros : undefined}
        />
      </section>

      <section className="lista-eventos" aria-labelledby="eventos-listado">
        <div className="encabezado-panel">
          <h2 id="eventos-listado">Eventos</h2>
          {usuario && (
            <Link to={{ pathname: "/crear-evento", search }} className="boton-maqueta boton-principal">
              Nuevo evento
            </Link>
          )}
        </div>

        {usuario && inscripcionConfirmada?.usuario === usuario && (
          <p ref={avisoInscripcion} tabIndex={-1} className="aviso-exito" role="status">
            Tu inscripción se realizó correctamente.
          </p>
        )}

        {!errorFechas && (!consultaActual ? (
          <p className="panel-maqueta estado-pantalla" data-estado="carga" role="status">Cargando eventos…</p>
        ) : error ? (
          <div className="panel-maqueta estado-pantalla" data-estado="error">
            <p role="alert">{error}</p>
            <button type="button" className="boton-maqueta" onClick={() => setActualizacion((valor) => valor + 1)}>
              Reintentar
            </button>
          </div>
        ) : (
          <>
            {eventos.length === 0 && (
              <div className="estado-pantalla eventos-vacios" data-estado="vacio">
                <p role="status">
                  {hayFiltros
                    ? "No encontramos eventos que coincidan. Cambia la búsqueda o limpia los filtros."
                    : "No hay eventos disponibles."}
                </p>
                {hayFiltros && (
                  <button type="button" className="boton-maqueta" onClick={limpiarFiltros}>Limpiar filtros</button>
                )}
              </div>
            )}
            {eventos.map((evento) => (
              <FilaEvento key={evento.id} evento={evento} mostrarOcupacion>
                <Link to={{ pathname: `/eventos/${evento.id}`, search }} className="boton-maqueta">
                  Ver detalles
                </Link>
                <Link to={{ pathname: `/eventos/${evento.id}/inscritos`, search }} className="boton-maqueta">
                  Ver inscritos
                </Link>
                {!cargandoSesion && usuario && evento.es_creador === true && (
                  <Link to={{ pathname: `/eventos/${evento.id}/editar`, search }} className="boton-maqueta">
                    Editar
                  </Link>
                )}
                <InscripcionEvento evento={evento} alCompletar={confirmarInscripcion} />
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
        ))}
      </section>
    </main>
  );
}

function PaginaNoEncontrada() {
  return (
    <main className="contenedor-maqueta">
      <section className="panel-maqueta estado-pantalla" aria-labelledby="pagina-no-encontrada">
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
        <Encabezado />
        <section className="contenido-aplicacion">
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
        </section>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
