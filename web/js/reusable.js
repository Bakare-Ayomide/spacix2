// Global Reusable Elements manager backed by MySQL (/api/elements.php): saved songs, characters, wardrobe, environments, and media assets.
import { el, icon, toast, apiHeaders, getGuestId } from "./util.js";
import { t } from "./i18n.js";

function normalizeElement(it) {
  return {
    id: it.id,
    category: it.category || "media",
    name: it.name || it.title || "Untitled Asset",
    url: it.url || it.data?.url || "",
    thumbnail: it.thumbnail || it.thumbnail_url || it.url || it.data?.thumbnail || "",
    storage_type: it.storage_type || it.data?.storage_type || "ftp",
    media_uuid: it.media_uuid || it.data?.media_uuid || null,
    mime_type: it.mime_type || it.data?.mime_type || null,
    file_size: it.file_size ?? it.data?.file_size ?? null,
    meta: it.meta || it.data || {},
    created: it.created || it.created_at || new Date().toISOString(),
  };
}

class ReusableStore {
  constructor() {
    this.items = [];
    this.loaded = false;
    this.loading = false;
    this._loadPromise = null;
    this.listeners = new Set();

    if (typeof window !== "undefined") {
      window.addEventListener("auth-change", () => {
        this.load(true).catch(() => {});
      });
    }
  }

  _emit() {
    for (const fn of this.listeners) fn();
  }

  on(fn) {
    this.listeners.add(fn);
    if (!this.loaded && !this.loading) {
      this.load().catch(() => {});
    }
    return () => this.listeners.delete(fn);
  }

  async load(force = false) {
    if (this._loadPromise && !force) return this._loadPromise;
    this.loading = true;
    const p = (async () => {
      try {
        const res = await fetch(`/api/elements.php?guest_id=${encodeURIComponent(getGuestId())}`, {
          headers: apiHeaders(),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = await res.json();
        if (Array.isArray(rows)) {
          this.items = rows.map(normalizeElement).filter((x) => Boolean(x.url));
        }
        this.loaded = true;
        this._emit();
        return this.items;
      } catch (err) {
        this.loaded = true;
        this._emit();
        throw err;
      } finally {
        this.loading = false;
        this._loadPromise = null;
      }
    })();
    this._loadPromise = p;
    return p;
  }

  list(category = null) {
    if (!category || category === "all") return this.items;
    return this.items.filter((it) => it.category === category);
  }

  async add(item) {
    if (!item?.url) throw new Error("Element URL is required");
    if (String(item.url).startsWith("blob:")) {
      throw new Error("Temporary blob URLs cannot be persisted; upload the file first.");
    }
    const payload = {
      id: item.id || undefined,
      category: item.category || "media",
      name: item.name || item.title || "Untitled Asset",
      title: item.name || item.title || "Untitled Asset",
      url: item.url,
      thumbnail: item.thumbnail || item.url,
      storage_type: item.storage_type || (String(item.url).includes("runware.ai") ? "runware" : "ftp"),
      media_uuid: item.media_uuid || null,
      mime_type: item.mime_type || null,
      file_size: item.file_size ?? null,
      meta: item.meta || {},
      guest_id: getGuestId(),
    };

    const res = await fetch("/api/elements.php", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || `Failed to save element (HTTP ${res.status})`);
    }
    const entry = normalizeElement(data.element || { ...payload, id: data.id, created: new Date().toISOString() });
    this.items = [entry, ...this.items.filter((it) => it.id !== entry.id)];
    this.loaded = true;
    this._emit();
    toast(t("toast.saved_element") || "Saved to Reusable Elements");
    return entry;
  }

  async remove(id) {
    const prev = this.items;
    this.items = this.items.filter((it) => it.id !== id);
    this._emit();
    try {
      const res = await fetch(`/api/elements.php?id=${encodeURIComponent(id)}&guest_id=${encodeURIComponent(getGuestId())}`, {
        method: "DELETE",
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast(t("toast.deleted") || "Deleted");
    } catch (err) {
      this.items = prev;
      this._emit();
      toast(err.message || "Failed to delete element", { error: true });
    }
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

  let off = () => {};
  const closeModal = () => {
    off();
    modal.remove();
  };

  const header = el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" } },
    el("h3", { class: "display", style: { margin: 0, fontSize: "20px" } }, "Select from Reusable Elements"),
    el("button", { class: "icon-btn", type: "button", onclick: closeModal }, icon("x")));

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
    if (reusable.loading && !reusable.items.length) {
      grid.replaceChildren(el("div", { class: "empty", style: { gridColumn: "1 / -1", textAlign: "center", padding: "40px" } }, "Loading your saved elements from database..."));
      return;
    }
    const items = reusable.list(selectedCat).filter((it) => !query || it.name.toLowerCase().includes(query));
    if (!items.length) {
      grid.replaceChildren(el("div", { class: "empty", style: { gridColumn: "1 / -1", textAlign: "center", padding: "40px" } }, "No reusable elements found in this category."));
      return;
    }
    grid.replaceChildren(...items.map((it) => {
      const isAudio = it.category === "audio";
      const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(it.url || "");
      const mediaBox = isAudio
        ? el("div", { class: "media audio wave", style: { height: "110px", display: "flex", alignItems: "center", justifyContent: "center", background: "#111" } }, icon("audio"))
        : isVideo
          ? el("div", { style: { height: "110px", background: "#000", overflow: "hidden" } }, el("video", { src: it.url, muted: true, playsinline: true, style: { width: "100%", height: "100%", objectFit: "cover" } }))
          : el("div", { style: { height: "110px", background: "#000", overflow: "hidden" } }, el("img", { src: it.thumbnail || it.url, alt: it.name, style: { width: "100%", height: "100%", objectFit: "cover" } }));

      const card = el("button", {
        type: "button",
        style: { display: "flex", flexDirection: "column", background: "var(--panel-2)", border: "1px solid var(--line)", borderRadius: "10px", overflow: "hidden", cursor: "pointer", textAlign: "left", padding: 0 },
        onclick: () => {
          onSelect(it);
          closeModal();
        },
      },
      mediaBox,
      el("div", { style: { padding: "8px", width: "100%", boxSizing: "border-box" } },
        el("b", { style: { display: "block", fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, it.name),
        el("small", { class: "dim", style: { fontSize: "11px", textTransform: "uppercase" } }, `${it.category} · ${it.storage_type === "runware" ? "Runware" : "FTP"}`)));
      return card;
    }));
  }

  off = reusable.on(drawGrid);
  if (!reusable.loaded) reusable.load().catch(() => {});
  drawPills();
  drawGrid();

  content.append(header, searchInput, pills, grid);
  modal.append(content);
  document.body.append(modal);
}
