
import { auth } from "./firebase";

const API_URL = import.meta.env.VITE_API_URL;

export async function apiFetch(endpoint, options = {}) {
  const usuario = auth.currentUser;

  const token = usuario
    ? await usuario.getIdToken()
    : null;

  const headers = {
    ...options.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (!(options.body instanceof FormData) && options.body) {
    headers["Content-Type"] = "application/json";
  }

  const respuesta = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (respuesta.status === 204) {
    return null;
  }

  const contenido = await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    const error = new Error(
      contenido?.detail || "Error al comunicarse con el servidor"
    );

    error.status = respuesta.status;
    error.data = contenido;

    throw error;
  }

  return contenido;
}

