
import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation } from "react-router-dom";
import { useRef, useState } from "react";

const erroresDeAcceso = {
  "auth/popup-blocked": "Permite las ventanas emergentes para este sitio y vuelve a intentarlo.",
  "auth/network-request-failed": "Revisa tu conexión y vuelve a intentar el inicio de sesión.",
};

function Login() {
  const { iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [error, setError] = useState("");
  const [cancelado, setCancelado] = useState(false);
  const [cargando, setCargando] = useState(false);
  const enviando = useRef(false);

  const manejarLogin = async () => {
    if (enviando.current) return;
    enviando.current = true;
    setCargando(true);
    setError("");
    setCancelado(false);

    try {
      await iniciarSesion();

      const destino = location.state?.from || "/eventos";
      navigate(destino, { replace: true });
    } catch (err) {
      if (err?.code === "auth/popup-closed-by-user") {
        setCancelado(true);
      } else {
        setError(erroresDeAcceso[err?.code] || "No pudimos iniciar sesión con Google. Vuelve a intentarlo.");
      }
    } finally {
      enviando.current = false;
      setCargando(false);
    }
  };

  return (
    <main className="contenedor-maqueta acceso-maqueta">
      <section className="panel-maqueta estado-pantalla" aria-labelledby="titulo-login">
        <h1 id="titulo-login" className="titulo-maqueta">Inicia sesión para continuar</h1>
        <p>{location.state?.from
          ? "Entra con Google y volverás a la página que estabas visitando."
          : "Entra con Google para acceder a tu cuenta."}</p>

        <button
          type="button"
          onClick={manejarLogin}
          disabled={cargando}
          className="boton-maqueta boton-formulario"
        >
          <span className="icono-google" aria-hidden="true" />
          {cargando ? "Ingresando…" : "Continuar con Google"}
        </button>

        {cancelado && (
          <p role="status" className="aviso-info">Inicio de sesión cancelado. Puedes volver a intentarlo cuando quieras.</p>
        )}
        {error && (
          <p role="alert" className="aviso-error">{error}</p>
        )}
      </section>
    </main>
  );
}

export default Login;

