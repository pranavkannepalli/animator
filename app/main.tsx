import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./animator.css";

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
