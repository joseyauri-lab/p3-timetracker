import { Route, Routes } from "react-router-dom";
import { SignedIn } from "./components/SignedIn";
import { LanguageProvider } from "./i18n/LanguageProvider";
import { AuthCallback } from "./pages/AuthCallback";
import { Board } from "./pages/Board";
import { Boards } from "./pages/Boards";
import { Connect } from "./pages/Connect";
import { Privacy } from "./pages/Privacy";
import { Reports } from "./pages/Reports";
import { ReportSettings } from "./pages/ReportSettings";
import { Task } from "./pages/Task";

export function App() {
  return (
    <LanguageProvider>
      <Routes>
        <Route path="/" element={<Connect />} />
        <Route path="/auth/callback" element={<AuthCallback provider="trello" />} />
        <Route path="/auth/jira/callback" element={<AuthCallback provider="jira" />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route element={<SignedIn />}>
          <Route path="/boards" element={<Boards />} />
          <Route path="/boards/:boardId" element={<Board />} />
          <Route path="/boards/:boardId/cards/:cardId" element={<Task />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/reports/settings" element={<ReportSettings />} />
        </Route>
      </Routes>
    </LanguageProvider>
  );
}
