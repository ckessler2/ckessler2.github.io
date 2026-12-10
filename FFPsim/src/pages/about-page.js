function link(text, href) {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  a.target = "_blank";
  a.rel = "noreferrer";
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
      "FFPsim simulates a thin plate falling freely through still air, in two dimensions. ",
      "The equations, introduced by ",
      link("Li et al., 2022", "https://doi.org/10.1017/jfm.2022.89"),
      ", predict the quasi-steady aerodynamic forces on plates with different centre-of-mass positions. ",
      "They reproduce fluttering, tumbling, bounding, gliding and diving.",
    ),
    paragraph(
      "For a lay summary of the topic, see ",
      link("Li and Ristroph, 2022", "https://www.siam.org/publications/siam-news/articles/the-unconventional-aerodynamics-of-paper-airplanes/"),
      ".",
    ),
    paragraph(
      "FFPsim solves the equations in nondimensional form, in your browser: nothing is sent anywhere. ",
      "The default values describe the seed of Alsomitra macrocarpa, which glides. ",
      "The MATLAB original is on the Source code tab.",
    ),
  );
  return page;
}
