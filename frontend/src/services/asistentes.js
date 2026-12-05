import { apiFetch } from "./api";

export async function buscarAsistente(correo, signal) {
  const busqueda = new URLSearchParams({ search: correo });
  const correoBuscado = correo.toLowerCase();
  let ruta = `/api/asistentes/?${busqueda}`;

  while (ruta) {
    signal.throwIfAborted();
    const pagina = await apiFetch(ruta, { signal });
    if (!Array.isArray(pagina?.results)) throw new Error("Respuesta sin resultados de asistentes.");
    const asistente = pagina.results.find(
      (persona) => persona.correo?.toLowerCase() === correoBuscado
    );
    if (asistente || !pagina.next) return asistente ?? null;

    const siguiente = new URL(pagina.next, new URL(ruta, window.location.origin));
    ruta = siguiente.pathname + siguiente.search;
  }

  return null;
}
