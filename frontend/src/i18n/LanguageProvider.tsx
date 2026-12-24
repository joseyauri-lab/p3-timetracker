import { useCallback, useEffect, useState, type ReactNode } from "react";
import { LanguageContext, savedLanguage, saveLanguage, type Language } from ".";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setState] = useState<Language>(savedLanguage);

  const setLanguage = useCallback((next: Language) => {
    saveLanguage(next);
    setState(next);
  }, []);

  // Para los lectores de pantalla y el corrector ortográfico.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return <LanguageContext value={{ language, setLanguage }}>{children}</LanguageContext>;
}
