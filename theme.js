// Dark mode follows the system until the visitor ticks or unticks the box.
(function () {
  var box = document.getElementById("theme-switch");
  var system = matchMedia("(prefers-color-scheme: dark)");
  function show() { box.checked = (document.body.dataset.theme || (system.matches ? "dark" : "light")) === "dark"; }
  box.addEventListener("change", function () {
    var theme = box.checked ? "dark" : "light";
    document.body.dataset.theme = theme;
    try { localStorage.setItem("site-theme", theme); } catch (e) {}
  });
  system.addEventListener("change", show);
  show();
})();
