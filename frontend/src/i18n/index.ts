import { createContext, useContext } from "react";
import { en, type Messages } from "./en";
import { es } from "./es";
import { fr } from "./fr";

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

const MESSAGES: Record<Language, Messages> = { en, fr, es };
const SHOWN_KEY = "p3tt_language";
const PICKED_KEY = "p3tt_language_picked";

const read = (key: string) =>
  LANGUAGES.find(({ code }) => code === localStorage.getItem(key))?.code ?? null;

// El último idioma que se vio en este navegador. La primera vez es inglés, sin adivinarlo
// por la configuración del navegador.
export const savedLanguage = (): Language => read(SHOWN_KEY) ?? "en";
export const saveLanguage = (language: Language) => localStorage.setItem(SHOWN_KEY, language);

// Lo que la persona eligió antes de entrar, para llevarlo a su perfil al entrar. Va aparte
// del anterior, que pudo quedar de otra persona que usó este navegador.
export const pickedLanguage = (): Language | null => read(PICKED_KEY);
export const setPickedLanguage = (language: Language) => localStorage.setItem(PICKED_KEY, language);
export const clearPickedLanguage = () => localStorage.removeItem(PICKED_KEY);

export const LanguageContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
}>({
  language: "en",
  setLanguage: () => {},
});

export function useI18n() {
  const { language, setLanguage } = useContext(LanguageContext);
  return { t: MESSAGES[language], language, setLanguage };
}
