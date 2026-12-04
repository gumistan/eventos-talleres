import { useId } from "react";

const dia = new Intl.DateTimeFormat("es-CO", { day: "2-digit" });
const mes = new Intl.DateTimeFormat("es-CO", { month: "short" });
const hora = new Intl.DateTimeFormat("es-CO", {
  hour: "numeric",
  minute: "2-digit",
});

export function FiltrosEventos({
  busqueda, lugar, orden, desde, hasta, errorFechas, cambiarFiltro, limpiarFiltros,
}) {
  const errorId = useId();

  return (
    <div className="filtros-eventos">
      <label>
        Buscar
        <input
          type="search"
          placeholder="Nombre o descripción"
          value={busqueda}
          onChange={(e) => cambiarFiltro("busqueda", e.target.value)}
        />
      </label>
      <label>
        Lugar
        <input
          type="search"
          placeholder="Todos los lugares"
          value={lugar}
          onChange={(e) => cambiarFiltro("lugar", e.target.value)}
        />
      </label>
      {orden !== undefined && (
        <label>
          Ordenar por
          <select value={orden} onChange={(e) => cambiarFiltro("orden", e.target.value)}>
            <option value="fecha">Fecha ascendente</option>
            <option value="-fecha">Fecha descendente</option>
            <option value="-cupo">Mayor cupo</option>
          </select>
        </label>
      )}
      {desde !== undefined && (
        <label>
          Desde
          <input type="date" value={desde} onChange={(e) => cambiarFiltro("desde", e.target.value)} />
        </label>
      )}
      {hasta !== undefined && (
        <label>
          Hasta
          <input
            type="date"
            value={hasta}
            aria-invalid={Boolean(errorFechas)}
            aria-describedby={errorFechas ? errorId : undefined}
            onChange={(e) => cambiarFiltro("hasta", e.target.value)}
          />
        </label>
      )}
      {limpiarFiltros && (
        <button type="button" className="boton-maqueta limpiar-filtros" onClick={limpiarFiltros}>
          Limpiar filtros
        </button>
      )}
      {errorFechas && <p id={errorId} role="alert" className="error-filtros">{errorFechas}</p>}
    </div>
  );
}

function DisponibilidadEvento({ evento }) {
  const { cupos_disponibles: cupos } = evento;
  const textoCupos = cupos <= 0
    ? "Sin cupos"
    : `${cupos} ${cupos === 1 ? "cupo disponible" : "cupos disponibles"}`;
  return (
    <span className="cupos-evento" data-disponibilidad={cupos > 1 ? "disponible" : cupos === 1 ? "limitado" : "lleno"}>
      {textoCupos}
    </span>
  );

}

export function BarraOcupacion({ evento }) {
  const { cupo, cupos_disponibles: cupos } = evento;
  const ocupados = Math.max(0, Math.min(cupo - cupos, cupo));
  return (
    <progress
      className="ocupacion-evento"
      max={Math.max(cupo, 1)}
      value={ocupados}
      aria-label={`${ocupados} de ${cupo} cupos ocupados`}
    />
  );
}

export function FilaEvento({ evento, children, mostrarOcupacion = false }) {
  const fecha = new Date(evento.fecha);

  return (
    <article className="fila-evento">
      <time className="fecha-evento" dateTime={evento.fecha}>
        <strong>{dia.format(fecha)}</strong>
        <span>{mes.format(fecha).replace(".", "")}</span>
      </time>
      <div className="contenido-evento">
        <h3>{evento.nombre}</h3>
        {evento.descripcion && <p>{evento.descripcion}</p>}
        <div className="metadatos-evento">
          <span>{evento.lugar}</span>
          <span>{hora.format(fecha)}</span>
          {evento.es_creador
            ? <span className="texto-acento">Creado por ti</span>
            : evento.creado_por_nombre && <span>Creado por {evento.creado_por_nombre}</span>}
        </div>
        {mostrarOcupacion && (
          <div className="disponibilidad-evento">
            <BarraOcupacion evento={evento} />
            <DisponibilidadEvento evento={evento} />
          </div>
        )}
      </div>
      <div className="acciones-evento">
        {!mostrarOcupacion && <DisponibilidadEvento evento={evento} />}
        {children}
      </div>
    </article>
  );
}

export function PaginacionEventos({ pagina, total, anterior, siguiente, cambiarPagina }) {
  return (
    <nav className="paginacion-eventos" aria-label="Páginas de eventos">
      <span>{total} {total === 1 ? "evento" : "eventos"}</span>
      {total > 0 && (
        <div className="acciones-evento">
          <button className="boton-maqueta" disabled={!anterior} onClick={() => cambiarPagina(pagina - 1)}>
            Anterior
          </button>
          <span>Página {pagina}</span>
          <button className="boton-maqueta" disabled={!siguiente} onClick={() => cambiarPagina(pagina + 1)}>
            Siguiente
          </button>
        </div>
      )}
    </nav>
  );
}
