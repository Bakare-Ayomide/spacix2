// Review marks on studio examples persisted locally in browser storage.
import { el, icon, store, toast } from "./util.js";
import { t } from "./i18n.js";
import { hosted } from "./catalog.js";

let marks = store.get("flags", {}) || {};
const subs = new Set();
const emit = () => { for (const fn of subs) fn(marks); };

export const flags = {
  key: (appId, inputId = null, value = null) => (inputId === null ? appId : `${appId}/${inputId}/${value}`),
  is: (key) => Boolean(marks[key]),
  keys: () => Object.keys(marks),
  count: () => Object.keys(marks).length,
  async load() {
    marks = store.get("flags", {}) || {};
    emit();
  },
  async set(key, mediocre) {
    if (mediocre) marks[key] = true;
    else delete marks[key];
    store.set("flags", marks);
    emit();
  },
  on(fn) { subs.add(fn); return () => subs.delete(fn); },
};

// every button on the page follows the store, so the wall, the picker and the viewer agree
flags.on(() => {
  for (const b of document.querySelectorAll("[data-flag-key]")) paint(b);
});

function paint(b) {
  const on = flags.is(b.dataset.flagKey);
  b.setAttribute("aria-pressed", String(on));
  b.title = on ? t("flag.unmark") : t("flag.mark");
  b.setAttribute("aria-label", b.title);
  if (b.dataset.flagLabel) b.lastChild.textContent = on ? t("flag.marked") : t("flag.mediocre");
}

/** The toggle. mini: an icon in a card's corner; otherwise a labelled button for a details panel. */
export function flagButton(key, { mini = false } = {}) {
  const b = el("button", { class: mini ? "mini flag" : "btn ghost flag", type: "button", "data-flag-key": key, ...(mini ? {} : { "data-flag-label": "1" }) },
    icon("thumbdown"), mini ? null : el("span", {}, ""));
  if (hosted) b.hidden = true;
  paint(b);
  b.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
    const next = !flags.is(key);
    await flags.set(key, next);
    toast(next ? t("flag.saved") : t("flag.cleared"));
  });
  return b;
}
