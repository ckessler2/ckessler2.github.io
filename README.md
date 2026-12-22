# ckessler2.github.io

Colin Kessler's personal academic site, served by GitHub Pages: https://ckessler2.github.io/

Everything is static HTML, CSS and JavaScript, with no build step. A few pages load libraries from
public CDNs (listed below). The MATLAB files are reference copies of the models; the site doesn't
use them.

## Pages

| Page | What it is | Built with |
| --- | --- | --- |
| [Homepage](https://ckessler2.github.io/) (`index.html`) | Bio and links, publications, conference proceedings and talks. A sidebar lists the browser tools (FFPsim, Dandidrone generator, vehicle_web_gui) and software projects. | HTML, CSS |
| [Photography](https://ckessler2.github.io/photography.html) (`photography.html`) | Photo gallery; the photos are in `photos/`. | HTML, CSS |
| [FFPsim](https://ckessler2.github.io/FFPsim/) (`FFPsim/`) | Freely Falling Plate Simulator: a 2D quasi-steady falling-plate model. Change the parameters and see a 3D animation, plots over time, the trajectory and the aerodynamic coefficients; validation cases (Alsomitra, Andersen et al. 2005); an Equations tab; export as CSV, SVG or PNG. | JavaScript (uPlot, three.js, KaTeX); MATLAB/Octave copy in `FFPsim/matlab/` |
| [Dandidrone generator](https://ckessler2.github.io/dandidrone-generator/) (`dandidrone-generator/`) | Outlines of dandelion-inspired filament structures from a diameter, filament width and count; solid or outline, optionally with open filament ends; DXF and SVG export. | JavaScript (MATLAB reference) |
| [Software projects](https://ckessler2.github.io/readme.html?repo=SAIV_2025_Alsomitra) (`readme.html?repo=NAME`) | Shows the README of the GitHub repository `ckessler2/NAME`, fetched when the page opens; nothing from it is stored here. Used for SAIV 2025 Case Study (under Software projects) and vehicle_web_gui (under Browser tools). | JavaScript (marked, DOMPurify, highlight.js) |
| [Estimate](https://ckessler2.github.io/Estimate/) (`Estimate/`) | Deprecated, not linked from the homepage: robustness bounds for ONNX models in the browser. See its README. | JavaScript (MathJax) |

[vehicle_web_gui](https://github.com/ckessler2/vehicle_web_gui), a web interface for Vehicle and the
Marabou verifier, has its own repository; the site shows its README.

## Other files

- `site.css`, `theme.js`, `fonts/`: the look every page shares (colours, Inter font, header, dark mode).
- `style_index.css`, `style_photography.css`: the homepage's (and README page's) and the gallery's own styles.
- `figures/`: publication thumbnails and logos. `PDFs/`: talk slides.
- `easyNNV/`, `robustness-calculator/`, `plate-model/`, `vehicle_web_gui/`: redirects from old addresses.
- `llms.txt`, `robots.txt`, `sitemap.xml`: for search engines and AI tools. `_config.yml` keeps `.md` files off the site.
- `serve.mjs`, `package.json`: a small local server (`npm start`); `python3 -m http.server` works too.
- `CLAUDE.md`, `LOG.md`, `archive/`: project notes.
