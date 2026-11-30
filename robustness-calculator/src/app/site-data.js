// The facts and questions in index.html's schema.org data (JSON-LD), written once there for search
// engines and AI readers and shown by the landing page (Quick facts, Questions and answers).

function read(id) {
  try {
    return JSON.parse(document.getElementById(id)?.textContent ?? "null");
  } catch {
    return null;
  }
}

/** The SoftwareApplication record: name, softwareVersion, dateModified, license, maintainer, ... */
export const software = () => read("easynnv-software") ?? {};

/** [{ question, answer }] from the FAQPage record. */
export const questions = () =>
  (read("easynnv-faq")?.mainEntity ?? []).map((q) => ({ question: q.name, answer: q.acceptedAnswer?.text ?? "" }));
