
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function RutaProtegida({ children }) {
  const { usuario, cargando } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p role="status">Comprobando sesión...</p>
      </div>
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
