import { createAppState } from "./state.js";
import { createRouter } from "./router.js";

const appRoot = document.getElementById("app");

// Display settings are remembered per browser; the first visit follows the system theme.
function savedDisplay() {
  try {
    return JSON.parse(localStorage.getItem("vehicle-web-gui-display") ?? "null");
  } catch {
    return null;
  }
}
const display = savedDisplay();
const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;

const state = createAppState({
  useSansSerif: display?.useSansSerif ?? true,
  useDarkMode: display?.useDarkMode ?? prefersDark,
});

const router = createRouter(appRoot, state);
router.start();
