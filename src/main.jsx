import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import Landing from "./landing/Landing.jsx";
import { applyTheme } from "./themes.js";
import "./styles.css";
import "./landing/landing.css";

// Two pages, one bundle entry: "/" is the landing page, "/passport" is the
// map app. The app (three.js, geometry) is a lazy chunk, so the landing page
// never downloads it. Unknown paths reach index.html through the Workers
// assets SPA fallback (see wrangler.jsonc).
const App = lazy(() => import("./App.jsx"));
const isApp = /^\/passport\/?$/.test(window.location.pathname);

if (isApp) {
  // Paint the theme before React mounts so there's no flash of the wrong palette.
  try {
    const saved = JSON.parse(localStorage.getItem("travel.passport.v1") ?? "{}");
    applyTheme(saved?.settings?.theme);
  } catch {
    applyTheme();
  }
  document.title = "Passport — where you've been";
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {isApp ? (
      <Suspense fallback={<div className="boot">Loading your passport…</div>}>
        <App />
      </Suspense>
    ) : (
      <Landing />
    )}
  </StrictMode>,
);
