// The model's equations. To be written in full (owner, 2026-12-11): Li et al.'s dimensional
// equations, then the nondimensionalisation (not yet published, so left blank for now).

function section(title, text) {
  const node = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = title;
  const p = document.createElement("p");
  p.className = "muted-text";
  p.textContent = text;
  node.append(heading, p);
  return node;
}

export function renderEquationsPage() {
  const page = document.createElement("section");
  page.className = "page-flow about";
  page.append(
    section("Dimensional equations (Li et al., 2022)", "To be added."),
    section("Nondimensionalisation", "To be added once published."),
  );
  return page;
}
