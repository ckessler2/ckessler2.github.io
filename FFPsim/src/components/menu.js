/** A small drop-down: a button that opens a list of actions or a note. Closes on any click outside. */
export function createMenu(label, content, { align = "left" } = {}) {
  const menu = document.createElement("details");
  menu.className = `menu menu-${align}`;
  const summary = document.createElement("summary");
  summary.className = "secondary-button";
  summary.textContent = label;
  const panel = document.createElement("div");
  panel.className = "menu-panel";
  if (Array.isArray(content)) {
    for (const { text, onClick } of content) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "menu-item";
      item.textContent = text;
      item.addEventListener("click", () => {
        menu.open = false;
        onClick();
      });
      panel.append(item);
    }
  } else {
    panel.append(content);
  }
  menu.append(summary, panel);
  // Open towards the side with room, so the panel never leaves the screen.
  menu.addEventListener("toggle", () => {
    if (!menu.open) return;
    panel.classList.remove("menu-flip", "menu-unflip");
    const rect = panel.getBoundingClientRect();
    if (rect.right > document.documentElement.clientWidth) panel.classList.add("menu-flip");
    else if (rect.left < 0) panel.classList.add("menu-unflip");
  });
  return menu;
}

document.addEventListener("pointerdown", (event) => {
  for (const menu of document.querySelectorAll("details.menu[open]")) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
