
import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation } from "react-router-dom";
import { useState } from "react";

function Login() {
  const { iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const manejarLogin = async () => {
    try {
      setCargando(true);
      setError("");

      await iniciarSesion();

      const destino = location.state?.from || "/eventos";
      navigate(destino, { replace: true });
    } catch (error) {
      console.error(error);
      setError("No fue posible iniciar sesión. Inténtalo nuevamente.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="bg-white p-8 rounded-xl shadow-md w-full max-w-md text-center">
        <h1 className="text-2xl font-bold mb-3">
          Eventos y Talleres UFPS
        </h1>

        <p className="text-gray-600 mb-6">
          Inicia sesión para acceder a tu cuenta.
        </p>

        <button
          type="button"
          onClick={manejarLogin}
          disabled={cargando}
          className="w-full border rounded-lg py-3 hover:bg-gray-100 disabled:opacity-50"
        >
          {cargando ? "Ingresando..." : "Continuar con Google"}
        </button>

        {error && (
          <p role="alert" className="text-red-600 mt-4">{error}</p>
        )}
      </div>
    </div>
  );
}

export default Login;

