import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../services/api";
import { FilaEvento, FiltrosEventos, PaginacionEventos } from "./ListaEventos";

const TAMANO_PAGINA = 10;

export default function MisEventos() {
  const [filtros, setFiltros] = useState({ busqueda: "", lugar: "", orden: "fecha" });
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [reintento, setReintento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    async function cargarEventos() {
      const propios = [];
      let paginaActual = 1;
      let siguiente;

      do {
        const datos = await apiFetch(`/api/eventos/?page=${paginaActual}`, {
          signal: control.signal,
        });
        if (control.signal.aborted) return;
        propios.push(...datos.results.filter((evento) => evento.es_creador));
        siguiente = datos.next;
        paginaActual += 1;
      } while (siguiente);

      setResultado(propios);
    }

    cargarEventos().catch((err) => {
      if (!control.signal.aborted) setError(err.message || "No se pudieron cargar tus eventos.");
    });

    return () => control.abort();
  }, [reintento]);

  function cambiarFiltro(campo, valor) {
    setPagina(1);
    setFiltros((actual) => ({ ...actual, [campo]: valor }));
  }

  const busqueda = filtros.busqueda.trim().toLocaleLowerCase("es");
  const lugar = filtros.lugar.trim().toLocaleLowerCase("es");
  const filtrados = resultado?.filter((evento) => {
    const coincideTexto = [evento.nombre, evento.descripcion]
      .some((texto) => (texto || "").toLocaleLowerCase("es").includes(busqueda));
    return coincideTexto && (!lugar || evento.lugar.toLocaleLowerCase("es") === lugar);
  });

  filtrados?.sort((a, b) => {
    if (filtros.orden === "-cupo") return b.cupo - a.cupo;
    const diferencia = Date.parse(a.fecha) - Date.parse(b.fecha);
    return filtros.orden === "-fecha" ? -diferencia : diferencia;
  });

  const inicioPagina = (pagina - 1) * TAMANO_PAGINA;

  return (
    <section className="panel-maqueta" aria-labelledby="mis-eventos-titulo">
      <div className="encabezado-panel">
        <h2 id="mis-eventos-titulo">Mis eventos creados</h2>
        <Link to="/crear-evento" className="boton-maqueta boton-principal">Nuevo evento</Link>
      </div>
      <FiltrosEventos {...filtros} cambiarFiltro={cambiarFiltro} />

      {error ? (
        <div className="estado-eventos">
          <p className="texto-error" role="alert">{error}</p>
          <button className="boton-maqueta" onClick={() => {
            setError("");
            setReintento((intento) => intento + 1);
          }}>Reintentar</button>
        </div>
      ) : !resultado ? (
        <p className="estado-eventos" role="status">Cargando tus eventos…</p>
      ) : filtrados.length === 0 ? (
        <p className="estado-eventos" role="status">
          {filtros.busqueda.trim() || filtros.lugar.trim()
            ? "No hay eventos que coincidan con los filtros."
            : "Todavía no has creado eventos."}
        </p>
      ) : (
        <>
          {filtrados.slice(inicioPagina, inicioPagina + TAMANO_PAGINA).map((evento) => (
            <FilaEvento key={evento.id} evento={evento}>
              <Link className="boton-maqueta" to={`/eventos/${evento.id}`}>Ver detalles</Link>
              <Link className="boton-maqueta" to={`/eventos/${evento.id}/editar`}>Editar</Link>
            </FilaEvento>
          ))}
          <PaginacionEventos
            pagina={pagina}
            total={filtrados.length}
            anterior={pagina > 1}
            siguiente={inicioPagina + TAMANO_PAGINA < filtrados.length}
            cambiarPagina={setPagina}
          />
        </>
      )}
    </section>
  );
}
