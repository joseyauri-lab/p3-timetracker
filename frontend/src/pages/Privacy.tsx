import { Link } from "react-router-dom";
import { Header } from "../components/Header";
import { useI18n } from "../i18n";

// Pública, sin sesión: Atlassian pide su dirección para dejar entrar a otras cuentas (ver
// docs/despliegue.md §5.1). Si cambia lo que guarda la app, hay que cambiar estos textos.
export function Privacy() {
  const { t } = useI18n();
  const { title, intro, items, use, seen, remove } = t.privacy;
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-5 px-gutter pt-8 pb-16 text-pretty">
        <h1 className="page-title">{title}</h1>
        <p>{intro}</p>
        <ul className="flex list-disc flex-col gap-2 pl-5">
          {Object.values(items).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{use}</p>
        <p>{seen}</p>
        <p>{remove}</p>
        <Link to="/" className="link self-start text-primary-dark">
          {t.callback.back}
        </Link>
      </main>
    </div>
  );
}
