import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConfigProvider } from "./config";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConfigProvider>
      <App />
    </ConfigProvider>
  </StrictMode>
);
