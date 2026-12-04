import { useState } from "react";
import { Link, NavLink, useLocation, useMatch } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Encabezado() {
  const { usuario, cargando, cerrarSesion } = useAuth();
  const { pathname, search, hash } = useLocation();
  const enLogin = useMatch("/login");
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const [errorSesion, setErrorSesion] = useState("");
  const [fotoFallida, setFotoFallida] = useState(null);

  const nombre = usuario?.displayName?.trim() || usuario?.email || "Mi perfil";
  const foto = usuario?.photoURL;
  const iniciales = nombre.split(/\s+/).slice(0, 2)
    .map((palabra) => Array.from(palabra)[0]).join("").toLocaleUpperCase("es");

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

  return (
    <header className="barra-maqueta">
      <div className="barra-contenido">
        <Link to="/eventos" className="marca-maqueta">
          <span className="simbolo-marca" aria-hidden="true">E</span>
          <span>Eventos y Talleres UFPS</span>
        </Link>
        {usuario ? (
          <nav className="acciones-cuenta" aria-label="Cuenta">
            <NavLink to="/perfil" className="enlace-perfil" aria-label={`Perfil de ${nombre}`} title={nombre}>
              {foto && foto !== fotoFallida ? (
                <img className="avatar-maqueta" src={foto} alt="" onError={() => setFotoFallida(foto)} />
              ) : (
                <span className="avatar-maqueta" aria-hidden="true">{iniciales}</span>
              )}
              <span className="nombre-cuenta">{nombre}</span>
            </NavLink>
            <NavLink to="/mis-inscripciones" className="boton-maqueta">Mis inscripciones</NavLink>
            <button type="button" onClick={salir} disabled={cerrandoSesion} className="boton-maqueta">
              {cerrandoSesion ? "Cerrando sesión…" : "Salir"}
            </button>
          </nav>
        ) : !cargando && !enLogin && (
          <Link to="/login" state={{ from: { pathname, search, hash } }} className="boton-maqueta">
            <span className="icono-google" aria-hidden="true" />
            Entrar con Google
          </Link>
        )}
        {usuario && errorSesion && <p className="aviso-sesion" role="alert">{errorSesion}</p>}
      </div>
    </header>
  );
}
