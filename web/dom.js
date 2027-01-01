/** Makes an element. Text is always set as text, never as HTML. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (value === true) node.setAttribute(name, "");
    else if (value !== false && value != null) node.setAttribute(name, value);
  }
  node.append(...children.flat(9).filter((c) => c != null && c !== false));
  return node;
}
export const input = (label, props) => el("label", {}, label, el("input", { autocomplete: "off", ...props }));
export const amount = (label, name, more = {}) => input(label, { name, inputmode: "decimal", placeholder: "0.00", maxlength: 14, ...more });
export const select = (label, name, options, chosen) => el("label", {}, label, el("select", { name, required: true }, options.map(([value, text]) => el("option", { value, selected: value === chosen }, text))));
/** A form that shows its own problem beside the button. */
export function form(props, children, button, work) {
  const problem = el("p", { class: "bad", role: "alert" });
  const f = el("form", props, children, problem, el("button", { class: "main" }, button));
  f.addEventListener("submit", (e) => {
    e.preventDefault(); problem.textContent = "";
    try { work(Object.fromEntries(new FormData(f)), f); } catch (x) { if (!x.message) throw x; problem.textContent = x.message; }
  });
  return f;
}
/** Asks in a small window. */
export function dialog(title, children, button, work) {
  const box = el("dialog", {}, el("h2", {}, title), form({}, children, button, (d) => { work(d); box.close(); }), el("button", { class: "plain", type: "button", onclick: () => box.close() }, "Back"));
  box.addEventListener("close", () => box.remove());
  document.body.append(box); box.showModal();
}
