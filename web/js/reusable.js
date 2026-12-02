// Global Reusable Elements manager: saved songs, characters, wardrobe, environments, and media assets.
import { store, el, icon, popover, closePopover, toast } from "./util.js";
import { t } from "./i18n.js";
import { thumb } from "./media.js";

class ReusableStore {
  constructor() {
    this.items = store.get("reusable_elements", []) || [];
    this.listeners = new Set();
  }
  _save() {
    store.set("reusable_elements", this.items);
    for (const fn of this.listeners) fn();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  list(category = null) {
    if (!category || category === "all") return this.items;
    return this.items.filter((it) => it.category === category);
  }
  add(item) {
    const entry = {
      id: item.id || `re-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category: item.category || "media", // audio, character, wardrobe, environment, media
      name: item.name || "Untitled Asset",
      url: item.url,
      thumbnail: item.thumbnail || item.url,
      meta: item.meta || {},
      created: new Date().toISOString(),
    };
    this.items.unshift(entry);
    this._save();
    toast(t("toast.saved_element") || "Added to Reusable Elements");
    return entry;
  }
  remove(id) {
    this.items = this.items.filter((it) => it.id !== id);
    this._save();
    toast(t("toast.deleted") || "Deleted");
  }
}

export const reusable = new ReusableStore();

export const REUSABLE_CATEGORIES = [
  { id: "all", label: "All Elements" },
  { id: "audio", label: "Songs & Audio" },
  { id: "character", label: "Characters & Sheets" },
  { id: "wardrobe", label: "Wardrobe & Outfits" },
  { id: "environment", label: "Locations & Environments" },
  { id: "media", label: "Images & Clips" },
];

/** Modal picker to select an asset from Reusable Elements */
export function openReusablePicker(category, onSelect) {
  let selectedCat = category || "all";
  let query = "";

  const modal = el("div", { class: "modal", role: "dialog", "aria-modal": "true" });
  const content = el("div", { class: "modal-card", style: { width: "640px", maxWidth: "90vw", maxHeight: "80vh", display: "flex", flexDirection: "column", background: "var(--panel)", border: "1px solid var(--line-2)", borderRadius: "16px", padding: "20px" } });
  
  const header = el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" } },
    el("h3", { class: "display", style: { margin: 0, fontSize: "20px" } }, "Select from Reusable Elements"),
    el("button", { class: "icon-btn", type: "button", onclick: () => modal.remove() }, icon("x")));

  const searchInput = el("input", {
    type: "search", placeholder: "Search saved elements...",
    style: { width: "100%", height: "38px", padding: "0 12px", borderRadius: "10px", background: "var(--bg)", border: "1px solid var(--line-2)", color: "var(--ink)", marginBottom: "12px", font: "inherit" },
    oninput: () => { query = searchInput.value.trim().toLowerCase(); drawGrid(); },
  });

  const pills = el("div", { class: "pills", style: { marginBottom: "14px", display: "flex", gap: "6px", flexWrap: "wrap" } });
  const grid = el("div", { style: { flex: 1, overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "10px", minHeight: "220px", padding: "4px" } });

  function drawPills() {
    pills.replaceChildren(...REUSABLE_CATEGORIES.map((cat) =>
      el("button", {
        type: "button", class: "btn small", "aria-pressed": String(selectedCat === cat.id),
        style: { background: selectedCat === cat.id ? "var(--accent)" : "var(--panel-2)", color: selectedCat === cat.id ? "var(--accent-ink)" : "var(--ink)" },
        onclick: () => { selectedCat = cat.id; drawPills(); drawGrid(); },
      }, cat.label)));
  }

  function drawGrid() {
    const items = reusable.list(selectedCat).filter((it) => !query || it.name.toLowerCase().includes(query));
    if (!items.length) {
      grid.replaceChildren(el("div", { class: "empty", style: { gridColumn: "1 / -1", textAlign: "center", padding: "40px" } }, "No reusable elements found in this category."));
      return;
    }
    grid.replaceChildren(...items.map((it) => {
      const isAudio = it.category === "audio";
      const mediaBox = isAudio
        ? el("div", { class: "media audio wave", style: { height: "110px", display: "flex", alignItems: "center", justifyContent: "center", background: "#111" } }, icon("audio"))
        : el("div", { style: { height: "110px", background: "#000", overflow: "hidden" } }, el("img", { src: it.thumbnail || it.url, alt: it.name, style: { width: "100%", height: "100%", objectFit: "cover" } }));
      
      const card = el("button", {
        type: "button",
        style: { display: "flex", flexDirection: "column", background: "var(--panel-2)", border: "1px solid var(--line)", borderRadius: "10px", overflow: "hidden", cursor: "pointer", textAlign: "left", padding: 0 },
        onclick: () => {
          onSelect(it);
          modal.remove();
        },
      },
      mediaBox,
      el("div", { style: { padding: "8px" } },
        el("b", { style: { display: "block", fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, it.name),
        el("small", { class: "dim", style: { fontSize: "11px", textTransform: "uppercase" } }, it.category)));
      return card;
    }));
  }

  drawPills();
  drawGrid();

  content.append(header, searchInput, pills, grid);
  modal.append(content);
  document.body.append(modal);
}
