import { Route, Routes } from "react-router-dom";
import { Login } from "./pages/Login";
import { Boards } from "./pages/Boards";
import { Cards } from "./pages/Cards";
import { CardDetail } from "./pages/CardDetail";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/boards" element={<Boards />} />
      <Route path="/boards/:boardId" element={<Cards />} />
      <Route path="/boards/:boardId/cards/:cardId" element={<CardDetail />} />
    </Routes>
  );
}
