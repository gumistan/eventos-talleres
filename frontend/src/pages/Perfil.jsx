
import { useEffect, useState } from "react";
import { apiFetch } from "../services/api";
import { useAuth } from "../context/AuthContext";

function Perfil() {
  const { usuario, cargando: cargandoSesion } = useAuth();

  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (cargandoSesion) return;

    async function cargarPerfil() {
      try {
        if (!usuario) {
          setError("No hay una sesión iniciada.");
          return;
        }

        console.log("Usuario Firebase:", usuario.email);

        const resultado = await apiFetch("/api/yo/");

        console.log("Respuesta Django:", resultado);

        setDatos(resultado);
      } catch (error) {
        console.error("Error al consultar el perfil:", error);
        setError(
          `Error ${error.status || ""}: ${error.message}`
        );
      } finally {
        setCargando(false);
      }
    }

    cargarPerfil();
  }, [usuario, cargandoSesion]);

  if (cargandoSesion || cargando) {
    return <p className="p-8">Cargando perfil...</p>;
  }

  if (error) {
    return <p className="p-8 text-red-600">{error}</p>;
  }

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">
        Perfil del usuario
      </h1>

      <p>ID: {datos.id}</p>
      <p>Nombre: {datos.nombre}</p>
      <p>Correo: {datos.correo}</p>
    </div>
  );
}

export default Perfil;
