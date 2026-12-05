export function esFalloDeRed(error) {
  return error instanceof TypeError || error?.code === "auth/network-request-failed";
}

export function mensajeErrorDeConsulta(error) {
  if (error?.status === 401) return "Sal y vuelve a entrar con Google para continuar.";
  if (error?.status === 403) return "Tu cuenta no tiene permiso para ver esta información.";
  if (error?.status >= 500) {
    return "Por ahora no pudimos cargar esta información. Vuelve a intentarlo en unos minutos.";
  }
  if (esFalloDeRed(error)) return "Revisa tu conexión y vuelve a intentarlo.";
  const detalle = error?.data?.detail;
  return typeof detalle === "string" && detalle
    ? detalle
    : "No pudimos completar la consulta. Vuelve a intentarlo.";
}
