
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import RutaProtegida from "./components/RutaProtegida";
import Perfil from "./pages/Perfil";
import Login from "./pages/Login";

function Inicio() {
  const { usuario, cerrarSesion } = useAuth();

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <header className="bg-white rounded-xl shadow p-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Eventos y Talleres UFPS
          </h1>
          <p className="text-gray-600">
            Bienvenido, {usuario?.displayName}
          </p>
        </div>

        <div className="flex items-center gap-4">
          <img
            src={usuario?.photoURL}
            alt="Foto de perfil"
            className="w-12 h-12 rounded-full"
          />

          <button
            onClick={cerrarSesion}
            className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
          >
            Cerrar sesión
          </button>
        </div>
      </header>

      <main className="mt-8">
        <h2 className="text-xl font-semibold">
          Próximos eventos
        </h2>
        <p className="text-gray-600 mt-2">
          Aquí aparecerán los eventos y talleres disponibles.
        </p>
      </main>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/eventos" replace />} />

          <Route path="/login" element={<Login />} />

          <Route
            path="/eventos"
            element={
              <RutaProtegida>
                <Inicio />
              </RutaProtegida>
            }
          />
          <Route
  path="/perfil"
  element={
    <RutaProtegida>
      <Perfil />
    </RutaProtegida>
  }
/>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
