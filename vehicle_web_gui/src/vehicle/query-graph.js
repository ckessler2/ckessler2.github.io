// A property's queries as a graph, like vehicle_gui's: the property, its and / or nodes and one box
// per query, coloured by the solver's answer. Drawn sideways (the property on the left, queries
// stacked on the right): plans are shallow but can have hundreds of queries, so the graph's width
// stays small and long lists scroll down. Vehicle's plan (the server's "plan" event) gives the
// shape; QueryStart / QueryFinish events give the answers (results.js, `queries`).

const SVG = "http://www.w3.org/2000/svg";
const BOX = { w: 120, small: 44, h: 40, gx: 22, gy: 8 }; // small: and / or nodes
export const MAX_DRAWN = 300; // queries; more are listed in Full output instead

function svg(tag, attrs, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
}

/** The plan as display nodes: { label, kind, id?, negated?, children }. */
export function displayTree(name, tree) {
  const leaf = (id, negated) => ({ label: `Query ${id}`, kind: "query", id, negated, children: [] });
  const convert = (node) => {
    if (node.kind === "and" || node.kind === "or") return { label: node.kind, kind: node.kind, children: node.children.map(convert) };
    if (node.kind === "query") {
      const leaves = node.ids.map((id) => leaf(id, node.negated));
      return leaves.length === 1 ? leaves[0] : { label: "or", kind: "or", children: leaves };
    }
    if (node.kind === "trivial") return { label: node.value ? "always true" : "always false", kind: "trivial", children: [] };
    return { label: "?", kind: "unknown", children: [] };
  };
  return { label: name, kind: "property", children: [convert(tree)] };
}

/** What a query's answer means, and whether it supports the property. */
export function queryState(state, negated) {
  if (state === "running") return { text: "solving…", tone: "running" };
  if (state === "error") return { text: "error", tone: "bad" };
  if (state === "sat") return negated ? { text: "counterexample", tone: "bad" } : { text: "witness", tone: "good" };
  if (state === "unsat") return negated ? { text: "no counterexample", tone: "good" } : { text: "no witness", tone: "bad" };
  return { text: "", tone: "idle" };
}

/** Leaves numbered top to bottom; a parent sits level with the middle of its children. */
export function layout(root) {
  let next = 0;
  let depth = 0;
  const place = (node, level) => {
    node.level = level;
    depth = Math.max(depth, level);
    if (!node.children.length) node.slot = next++;
    else {
      node.children.forEach((child) => place(child, level + 1));
      node.slot = (node.children[0].slot + node.children[node.children.length - 1].slot) / 2;
    }
  };
  place(root, 0);
  return { leaves: next, depth };
}

/** The graph as an <svg>; onPick(query number) when a query box is chosen. */
export function queryGraph(name, tree, states = {}, onPick = () => {}, picked = null) {
  const root = displayTree(name, tree);
  const { leaves, depth } = layout(root);
  const wide = (node) => (node.kind === "and" || node.kind === "or" ? BOX.small : BOX.w);
  // Each column is as wide as its widest node.
  const columns = Array(depth + 1).fill(0);
  const measure = (node) => {
    columns[node.level] = Math.max(columns[node.level], wide(node));
    node.children.forEach(measure);
  };
  measure(root);
  const left = columns.map((_, i) => columns.slice(0, i).reduce((sum, w) => sum + w + BOX.gx, 0));
  const x = (node) => left[node.level] + (columns[node.level] - wide(node)) / 2;
  const y = (node) => node.slot * (BOX.h + BOX.gy);
  const width = left[depth] + columns[depth];
  const height = leaves * (BOX.h + BOX.gy) - BOX.gy;
  const pad = 3; // room for the thick outline of the picked box
  const graph = svg("svg", { class: "vw-graph", width: width + 2 * pad, height: height + 2 * pad, viewBox: `${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}`, role: "group", "aria-label": `Queries of ${name}` });
  const draw = (node) => {
    for (const child of node.children) {
      const [x1, y1, x2, y2] = [x(node) + wide(node), y(node) + BOX.h / 2, x(child), y(child) + BOX.h / 2];
      const mid = (x1 + x2) / 2;
      graph.append(svg("path", { class: "vw-edge", d: `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}` }));
      draw(child);
    }
    const state = node.kind === "query" ? queryState(states[node.id], node.negated) : { text: "", tone: "idle" };
    const group = svg("g", { class: `vw-node is-${node.kind} is-${state.tone}${node.id === picked ? " is-picked" : ""}`, transform: `translate(${x(node)},${y(node)})` });
    const w = wide(node);
    group.append(svg("rect", { width: w, height: BOX.h, rx: w === BOX.small ? 20 : 6 }));
    group.append(svg("title", {}, node.label));
    group.append(svg("text", { x: w / 2, y: state.text ? 17 : 25, "text-anchor": "middle" }, node.label.length > 14 ? `${node.label.slice(0, 12)}…` : node.label));
    if (state.text) group.append(svg("text", { x: w / 2, y: 32, "text-anchor": "middle", class: "vw-node-state" }, state.text));
    if (node.kind === "query") {
      group.setAttribute("tabindex", "0");
      group.setAttribute("role", "button");
      group.setAttribute("aria-label", `${node.label}${state.text ? `: ${state.text}` : ""}`);
      group.addEventListener("click", () => onPick(node.id));
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onPick(node.id);
        }
      });
    }
    graph.append(group);
  };
  draw(root);
  return { graph, leaves };
}
