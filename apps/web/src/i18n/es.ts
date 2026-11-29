/** Spanish UI strings. Add a sibling file per language and pick it in i18n/index.ts. */
export const es = {
  app: { name: "aissistance", tagline: "Tu asistente personal, registrado y a la vista." },
  login: {
    title: "Entrar",
    emailLabel: "Tu correo",
    emailPlaceholder: "vos@ejemplo.com",
    send: "Enviarme un código",
    sentTo: "Te mandamos un código de 6 dígitos a",
    codeLabel: "Código",
    verify: "Entrar",
    otherEmail: "Usar otro correo",
    errors: {
      invalid_email: "Ese correo no parece válido.",
      rate_limited: "Pediste varios códigos seguidos. Esperá unos minutos y probá de nuevo.",
      invalid_code: "El código no es correcto.",
      expired: "El código venció o ya se usó. Pedí uno nuevo.",
      too_many_attempts: "Demasiados intentos. Pedí un código nuevo.",
    },
  },
  nav: { home: "Inicio", logout: "Salir" },
  areas: {
    health: "Salud",
    paperwork: "Trámites",
    finance: "Finanzas",
    home: "Hogar",
    vehicles: "Vehículos",
    pets: "Mascotas",
  },
  home: { greeting: "Hola", yourAreas: "Tus áreas" },
} as const;

export type Messages = typeof es;
