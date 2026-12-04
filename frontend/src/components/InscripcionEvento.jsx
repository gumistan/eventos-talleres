import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";

async function buscarAsistente(correo, signal) {
  let ruta = "/api/asistentes/";
  while (ruta) {
    const pagina = await apiFetch(ruta, { signal });
    const asistente = pagina.results.find(
      (persona) => persona.correo?.toLowerCase() === correo.toLowerCase()
    );
    if (asistente || !pagina.next) return asistente ?? null;
    const siguiente = new URL(pagina.next, window.location.origin);
    ruta = siguiente.pathname + siguiente.search;
  }
  return null;
}

export default function InscripcionEvento({ evento, alCompletar }) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();
  const navigate = useNavigate();
  const [usuarioEnModal, setUsuarioEnModal] = useState(null);
  const [reloj, setReloj] = useState(Date.now);
  const fechaEvento = Date.parse(evento.fecha);
  const inscripcionDisponible = evento.cupos_disponibles > 0 && fechaEvento > reloj;

  function abrir() {
    const ahora = Date.now();
    if (fechaEvento <= ahora) {
      setReloj(ahora);
      return;
    }
    if (!usuario) {
      const { pathname, search, hash } = ubicacion;
      navigate("/login", { state: { from: { pathname, search, hash } } });
      return;
    }
    setUsuarioEnModal(usuario);
  }

  function completar() {
    setUsuarioEnModal(null);
    alCompletar();
  }

  return (
    <>
      {inscripcionDisponible && (
        <button type="button" onClick={abrir} disabled={cargando} className="boton-maqueta boton-principal">
          Inscribirme
        </button>
      )}
      {usuario && usuarioEnModal === usuario && (
        <FormularioInscripcion
          evento={evento}
          usuario={usuario}
          alCerrar={() => setUsuarioEnModal(null)}
          alCompletar={completar}
        />
      )}
    </>
  );
}

function FormularioInscripcion({ evento, usuario, alCerrar, alCompletar }) {
  const id = useId();
  const envio = useRef(null);
  const [consulta, setConsulta] = useState(null);
  const [programa, setPrograma] = useState("");
  const [errorPrograma, setErrorPrograma] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    const control = new AbortController();

    async function cargar() {
      try {
        if (!usuario.email) throw new Error("No se pudo identificar tu correo.");
        const asistente = await buscarAsistente(usuario.email, control.signal);
        if (!control.signal.aborted) setConsulta({ asistente });
      } catch (err) {
        if (!control.signal.aborted) {
          setConsulta({ error: err.message || "No se pudo consultar tu registro." });
        }
      }
    }

    cargar();
    return () => {
      control.abort();
      envio.current?.abort();
    };
  }, [usuario]);

  async function confirmar(e) {
    e.preventDefault();
    if (!consulta || consulta.error || envio.current) return;

    let asistente = consulta.asistente;
    if (!asistente && !programa.trim()) {
      setMensaje("");
      setErrorPrograma("Escribe tu programa académico.");
      return;
    }

    const control = new AbortController();
    const { signal } = control;
    envio.current = control;
    setProcesando(true);
    setMensaje("");
    setErrorPrograma("");

    try {
      if (!asistente) {
        asistente = await apiFetch("/api/asistentes/", {
          method: "POST",
          body: JSON.stringify({
            nombre: usuario.displayName || usuario.email,
            correo: usuario.email,
            programa: programa.trim(),
          }),
          signal,
        });
        if (signal.aborted) return;
        setConsulta({ asistente });
      }

      const inscripciones = await apiFetch(
        `/api/inscripciones/?evento=${evento.id}&asistente=${asistente.id}`,
        { signal }
      );
      if (inscripciones.count > 0) throw new Error("Ya estás inscrito en este evento.");

      await apiFetch("/api/inscripciones/", {
        method: "POST",
        body: JSON.stringify({ evento: evento.id, asistente: asistente.id }),
        signal,
      });
      if (!signal.aborted) alCompletar();
    } catch (err) {
      if (signal.aborted) return;
      if (err.data?.programa) {
        setErrorPrograma([err.data.programa].flat().join(" "));
      } else {
        setMensaje(
          [err.data?.detail, err.data?.evento, err.data?.asistente, err.data?.correo]
            .flat().filter(Boolean).join(" ") || err.message || "No se pudo completar la inscripción."
        );
      }
    } finally {
      envio.current = null;
      if (!signal.aborted) setProcesando(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <form
        onSubmit={confirmar}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className="bg-white rounded-xl shadow-xl w-full max-w-md p-6"
      >
        <h2 id={id} className="text-2xl font-bold text-gray-800">Inscripción al evento</h2>
        <p className="text-gray-600 mt-2">{evento.nombre}</p>
        <p className="text-sm text-gray-500 mt-1">Correo: {usuario.email}</p>

        {!consulta ? (
          <p className="mt-5 text-blue-600">Consultando tus datos...</p>
        ) : consulta.asistente ? (
          <p className="mt-5 bg-blue-50 text-blue-800 p-4 rounded-lg">
            Ya tienes un registro como asistente. Utilizaremos tus datos existentes.
          </p>
        ) : !consulta.error && (
          <div className="mt-5">
            <label htmlFor={`${id}-programa`} className="block text-sm font-medium text-gray-700 mb-2">
              Programa académico
            </label>
            <input
              id={`${id}-programa`}
              value={programa}
              onChange={(e) => {
                setPrograma(e.target.value);
                setErrorPrograma("");
              }}
              aria-invalid={Boolean(errorPrograma)}
              aria-describedby={errorPrograma ? `${id}-programa-error` : undefined}
              placeholder="Ej. Ingeniería de Sistemas"
              className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {errorPrograma && (
              <p id={`${id}-programa-error`} role="alert" className="text-red-600 text-sm mt-1">{errorPrograma}</p>
            )}
          </div>
        )}

        {(mensaje || consulta?.error) && (
          <p role="alert" className="mt-4 p-3 rounded-lg text-sm bg-red-100 text-red-700">
            {mensaje || consulta.error}
          </p>
        )}

        <div className="flex gap-3 mt-6">
          <button type="button" onClick={alCerrar} disabled={procesando}
            className="flex-1 bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300 disabled:opacity-50">
            Cancelar
          </button>
          <button type="submit" disabled={!consulta || Boolean(consulta.error) || procesando}
            className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400">
            {!consulta ? "Consultando..." : procesando ? "Procesando..." : "Confirmar"}
          </button>
        </div>
      </form>
    </div>
  );
}
