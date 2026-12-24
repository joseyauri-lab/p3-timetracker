import type { ReactNode } from "react";
import { LANGUAGES, setPickedLanguage, useI18n, type Language } from "../i18n";

interface HeaderProps {
  dark?: boolean;
  onLanguage?: (language: Language) => void; // sin sesión se omite: la elección espera a que entre
  tool?: ReactNode; // aplicación conectada, junto al nombre
  children?: ReactNode;
}

export function Header({
  dark = false,
  onLanguage = setPickedLanguage,
  tool,
  children,
}: HeaderProps) {
  const { t, language, setLanguage } = useI18n();
  const selected = dark ? "bg-white text-ink" : "bg-primary-dark text-white";

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-gutter py-3.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-heading text-lg font-semibold">P3-TimeTracker</span>
        {tool}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label={t.header.language} className="flex gap-0.5">
          {LANGUAGES.map(({ code, name }) => (
            <button
              key={code}
              type="button"
              lang={code}
              aria-label={name}
              aria-pressed={language === code}
              onClick={() => {
                setLanguage(code);
                onLanguage(code);
              }}
              className={`min-h-11 min-w-11 rounded-lg text-sm font-semibold uppercase ${language === code ? selected : ""}`}
            >
              {code}
            </button>
          ))}
        </div>
        {children}
      </div>
    </header>
  );
}
