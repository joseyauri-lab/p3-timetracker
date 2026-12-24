// La sesión vive en el servidor y el navegador solo tiene una cookie que esta página no
// puede leer. Las versiones anteriores guardaban aquí el token de Trello en texto
// plano: se borra de los navegadores donde haya quedado.
export function removeLegacyToken(): void {
  localStorage.removeItem("p3tt_trello_token");
  localStorage.removeItem("p3tt_trello_username");
}
