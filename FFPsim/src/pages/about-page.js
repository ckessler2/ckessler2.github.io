function link(text, href) {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  a.target = "_blank";
  a.rel = "noreferrer";
  return a;
}

function download(text, href) {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  a.download = href.split("/").pop();
  return a;
}

function paragraph(...parts) {
  const p = document.createElement("p");
  p.append(...parts);
  return p;
}

export function renderAboutPage() {
  const page = document.createElement("section");
  page.className = "page-flow about";
  const heading = document.createElement("h2");
  heading.textContent = "What is this?";
  page.append(
    heading,
    paragraph(
      "See ",
      link("Li and Ristroph, 2022", "https://www.siam.org/publications/siam-news/articles/the-unconventional-aerodynamics-of-paper-airplanes/"),
      " for a lay summary of this topic.",
    ),
    paragraph(
      "Introduced by ",
      link("Li et al, 2022", "https://doi.org/10.1017/jfm.2022.89"),
      ", these equations predict 2D quasi-steady aerodynamic forces on free-falling thin plates with differing centre of mass (CoM) locations, and can predict fluttering, tumbling, bounding, gliding and diving. This client-side JavaScript app solves the equations in nondimensional form.",
    ),
    paragraph(
      "The same model as one MATLAB (or GNU Octave) file, with notes on each parameter: ",
      download("Download MATLAB", "matlab/ffpsim_2d.m"),
      ".",
    ),
    paragraph(
      "Validation cases: Alsomitra (the default), and the fluttering plate (β = 1/14) of ",
      link("Andersen, Pesavento and Wang, 2005", "https://doi.org/10.1017/S002211200500594X"),
      ", with that paper's coefficients converted to this model's form (no centre-of-mass offset).",
    ),
    paragraph(
      "The layout and style of the simulator are modelled after NASA's ",
      link("FoilSim", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/foilsimua"),
      ".",
    ),
  );
  return page;
}
