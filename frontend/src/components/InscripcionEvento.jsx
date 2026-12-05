import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";
import { buscarAsistente } from "../services/asistentes";
import { esFalloDeRed } from "../services/mensajes";

async function yaTieneInscripcion(evento, asistente, signal) {
  const pagina = await apiFetch(
    `/api/inscripciones/?evento=${evento}&asistente=${asistente}`,
    { signal }
  );
  return pagina.count > 0;
}

export default function InscripcionEvento({ evento, alCompletar, mostrarEstadoCerrado = false }) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();
  const navigate = useNavigate();
  const disparador = useRef(null);
  const [usuarioEnModal, setUsuarioEnModal] = useState(null);
  const [reloj, setReloj] = useState(Date.now);
  const fechaEvento = Date.parse(evento.fecha);
  const inscripcionDisponible = evento.cupos_disponibles > 0 && fechaEvento > reloj;
  const motivoCierre = fechaEvento <= reloj
    ? "Este evento ya finalizó. Las inscripciones están cerradas."
    : evento.cupos_disponibles <= 0 ? "Se agotaron los cupos de este evento." : "";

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
        <button ref={disparador} type="button" onClick={abrir} disabled={cargando} className="boton-maqueta boton-principal">
          Inscribirme
        </button>
      )}
      {mostrarEstadoCerrado && motivoCierre && <p className="aviso-info">{motivoCierre}</p>}
      {usuario && usuarioEnModal === usuario && (
        <FormularioInscripcion
          evento={evento}
          usuario={usuario}
          disparador={disparador}
          alCerrar={() => setUsuarioEnModal(null)}
          alCompletar={completar}
        />
      )}
    </>
  );
}

function FormularioInscripcion({ evento, usuario, disparador, alCerrar, alCompletar }) {
  const id = useId();
  const dialogo = useRef(null);
  const titulo = useRef(null);
  const envio = useRef(null);
  const [consulta, setConsulta] = useState(null);
  const [programa, setPrograma] = useState("");
  const [errorPrograma, setErrorPrograma] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [procesando, setProcesando] = useState(false);

  useLayoutEffect(() => {
    const ventana = dialogo.current;
    const origen = disparador.current;
    ventana.showModal();
    titulo.current.focus();

    return () => {
      ventana.close();
      if (origen?.isConnected && !origen.disabled) origen.focus({ preventScroll: true });
    };
  }, [disparador]);

  useEffect(() => {
    const control = new AbortController();

    async function cargar() {
      try {
        if (!usuario.email) {
          setConsulta({ error: "No se pudo identificar tu correo." });
          return;
        }
        const asistente = await buscarAsistente(usuario.email, control.signal);
        if (control.signal.aborted) return;
        const inscrito = asistente ? await yaTieneInscripcion(evento.id, asistente.id, control.signal) : false;
        if (!control.signal.aborted) setConsulta({ asistente, inscrito });
      } catch (err) {
        if (!control.signal.aborted) {
          setConsulta({
            error: esFalloDeRed(err)
              ? "No pudimos comprobar tu inscripción. Cierra esta ventana y vuelve a pulsar «Inscribirme»."
              : err.data?.detail || "No se pudo consultar tu registro. Inténtalo de nuevo.",
          });
        }
      }
    }

    cargar();
    return () => {
      control.abort();
      envio.current?.abort();
    };
  }, [evento.id, usuario]);

  function cerrar() {
    if (!envio.current) alCerrar();
  }

  function manejarTeclado(e) {
    if (e.key !== "Tab") return;
    const controles = [...e.currentTarget.querySelectorAll("button:not(:disabled), input:not(:disabled)")];
    const activo = document.activeElement;
    const limite = e.shiftKey ? controles[0] : controles.at(-1);

    if (!controles.includes(activo) || activo === limite) {
      e.preventDefault();
      const destino = e.shiftKey ? controles.at(-1) : controles[0];
      (destino || titulo.current).focus();
    }
  }

  async function confirmar(e) {
    e.preventDefault();
    if (!consulta || consulta.error || consulta.inscrito || envio.current) return;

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
    titulo.current.focus();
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

      if (await yaTieneInscripcion(evento.id, asistente.id, signal)) {
        if (!signal.aborted) setConsulta({ asistente, inscrito: true });
        return;
      }

      await apiFetch("/api/inscripciones/", {
        method: "POST",
        body: JSON.stringify({ evento: evento.id, asistente: asistente.id }),
        signal,
      });
      if (!signal.aborted) alCompletar();
    } catch (err) {
      if (signal.aborted) return;
      if (err.status === 400 && err.data?.asistente && asistente) {
        const inscrito = await yaTieneInscripcion(evento.id, asistente.id, signal).catch(() => false);
        if (signal.aborted) return;
        if (inscrito) {
          setConsulta({ asistente, inscrito: true });
          return;
        }
      }
      if (err.data?.programa) {
        setErrorPrograma([err.data.programa].flat().join(" "));
      } else {
        setMensaje(
          [err.data?.detail, err.data?.evento, err.data?.asistente, err.data?.correo]
            .flat().filter(Boolean).join(" ") || "No se pudo completar la inscripción. Inténtalo de nuevo."
        );
      }
    } finally {
      envio.current = null;
      if (!signal.aborted) setProcesando(false);
    }
  }

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={id}
      className="panel-maqueta dialogo-inscripcion"
      onKeyDown={manejarTeclado}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      <form onSubmit={confirmar} className="formulario-maqueta">
        <header>
          <h2 id={id} ref={titulo} tabIndex={-1} className="titulo-maqueta">Inscripción al evento</h2>
          <p className="subtitulo-maqueta">{evento.nombre}</p>
          <p className="subtitulo-maqueta">{usuario.email}</p>
        </header>

        {!consulta ? (
          <p className="estado-pantalla" data-estado="carga" role="status">Consultando tus datos…</p>
        ) : consulta.inscrito ? (
          <p className="aviso-info" role="status">Ya estás inscrito en este evento.</p>
        ) : consulta.asistente ? (
          <p className="aviso-info">Usaremos los datos de tu perfil para esta inscripción.</p>
        ) : !consulta.error && (
          <div className="campo-formulario">
            <label htmlFor={`${id}-programa`}>Programa académico</label>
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
            />
            {errorPrograma && (
              <p id={`${id}-programa-error`} role="alert" className="error-campo">{errorPrograma}</p>
            )}
          </div>
        )}

        {(mensaje || consulta?.error) && (
          <p role="alert" className="aviso-error">
            {mensaje || consulta.error}
          </p>
        )}

        <div className="acciones-dialogo">
          <button type="button" onClick={cerrar} disabled={procesando} className="boton-maqueta">
            {consulta?.inscrito || consulta?.error ? "Cerrar" : "Cancelar"}
          </button>
          {consulta && !consulta.error && !consulta.inscrito && (
            <button type="submit" disabled={procesando} className="boton-maqueta boton-principal">
              {procesando ? "Confirmando…" : "Confirmar"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
