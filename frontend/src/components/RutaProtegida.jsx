
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function RutaProtegida({ children }) {
  const { usuario, cargando } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (cargando) {
    return (
      <main className="contenedor-maqueta acceso-maqueta">
        <p className="panel-maqueta estado-pantalla" data-estado="carga" role="status">
          Comprobando sesión…
        </p>
      </main>
    );
  }

  if (!usuario) {
    return (
      <Navigate
        to="/login"
        state={{ from: { pathname, search, hash } }}
        replace
      />
    );
  }

  return children;
}

export default RutaProtegida;
