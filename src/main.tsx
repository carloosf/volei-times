import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { FeedbackProvider } from "./components/feedback";
import { bootCloud } from "./lib/sync/cloudClient";
import "./index.css";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <FeedbackProvider>
      <App />
    </FeedbackProvider>
  </StrictMode>,
);

// se este aparelho já está num grupo, volta a sincronizar (sem travar a abertura do app)
void bootCloud();
