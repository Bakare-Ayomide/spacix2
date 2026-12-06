// Global Reusable Elements view: explore, search, filter by category, upload to FTP server, and manage saved MySQL assets.
import { el, icon, toast, uploadManualFile } from "./util.js";
import { reusable, REUSABLE_CATEGORIES } from "./reusable.js";
import { openViewer } from "./viewer.js";

function renderElementMedia(it) {
  if (it.category === "audio") {
    return el("div", { class: "media audio wave", style: { height: "160px", background: "#111", display: "flex", alignItems: "center", justifyContent: "center" } }, icon("audio"));
  }
  if (it.url?.match(/\.(mp4|webm|mov)(\?|$)/i) || it.thumbnail?.match(/\.(mp4|webm|mov)(\?|$)/i)) {
    return el("div", { class: "media", style: { height: "160px", background: "#000" } }, el("video", { src: it.url, muted: true, playsinline: true, style: { width: "100%", height: "100%", objectFit: "cover" } }));
  }
  return el("div", { class: "media", style: { height: "160px", background: "#000" } },
    el("img", {
      src: it.thumbnail || it.url, alt: it.name, style: { width: "100%", height: "100%", objectFit: "cover" },
      onerror: (e) => {
        e.target.style.display = "none";
        e.target.parentElement.append(el("div", { style: { display: "grid", placeItems: "center", height: "100%", color: "var(--dim)" } }, icon("image")));
      },
    }));
}

export function elementsView() {
  let selectedCat = "all";
  let query = "";

  const uploadInput = el("input", {
    type: "file", accept: "image/*,video/*,audio/*", multiple: true, hidden: true,
    onchange: () => {
      const files = uploadInput.files;
      if (!files?.length) return;
      openUploadCategoryModal(Array.from(files));
      uploadInput.value = "";
    },
  });

  function openUploadCategoryModal(files) {
    let uploading = false;
    const statusNote = el("p", { class: "dim", style: { marginBottom: "16px", fontSize: "13px" } }, `Uploading ${files.length} file(s) to persistent FTP storage. Choose destination category:`);
    const buttonsWrap = el("div", { style: { display: "flex", flexDirection: "column", gap: "8px", marginBottom: "20px" } });
    const cancelBtn = el("button", { class: "btn ghost small", type: "button", onclick: () => { if (!uploading) modal.remove(); } }, "Cancel");

    const modal = el("div", { class: "modal", role: "dialog", "aria-modal": "true" });
    const content = el("div", { class: "modal-card", style: { width: "420px", maxWidth: "90vw", background: "var(--panel)", border: "1px solid var(--line-2)", borderRadius: "16px", padding: "20px" } },
      el("h3", { class: "display", style: { margin: "0 0 12px", fontSize: "18px" } }, "Select Category for Upload"),
      statusNote,
      buttonsWrap,
      el("div", { style: { display: "flex", justifyContent: "flex-end" } }, cancelBtn));

    for (const c of REUSABLE_CATEGORIES.filter((cat) => cat.id !== "all")) {
      buttonsWrap.append(
        el("button", {
          type: "button", class: "btn ghost small", style: { justifyContent: "flex-start", width: "100%" },
          onclick: async () => {
            if (uploading) return;
            uploading = true;
            cancelBtn.disabled = true;
            for (const b of buttonsWrap.querySelectorAll("button")) b.disabled = true;
            statusNote.textContent = `Uploading ${files.length} file(s) to FTP /uploads folder...`;
            try {
              let uploadedCount = 0;
              for (const file of files) {
                const up = await uploadManualFile(file);
                await reusable.add({
                  category: c.id,
                  name: file.name,
                  url: up.url,
                  thumbnail: up.url,
                  storage_type: "ftp",
                  mime_type: up.mime_type,
                  file_size: up.file_size,
                });
                uploadedCount++;
              }
              toast(`Uploaded ${uploadedCount} asset(s) to ${c.label}`);
              modal.remove();
              drawGrid();
            } catch (err) {
              toast(err.message || "Failed to upload file", { error: true });
              uploading = false;
              cancelBtn.disabled = false;
              for (const b of buttonsWrap.querySelectorAll("button")) b.disabled = false;
              statusNote.textContent = `Upload failed: ${err.message}. Pick a category to retry:`;
            }
          }
        }, c.label)
      );
    }

    modal.append(content);
    document.body.append(modal);
  }

  const searchInput = el("input", {
    type: "search", placeholder: "Search reusable elements...",
    style: { width: "100%", height: "38px", padding: "0 12px", borderRadius: "10px", background: "var(--panel)", border: "1px solid var(--line-2)", color: "var(--ink)", font: "inherit", maxWidth: "320px" },
    oninput: () => { query = searchInput.value.trim().toLowerCase(); drawGrid(); },
  });

  const pills = el("div", { class: "pills", style: { display: "flex", gap: "6px", flexWrap: "wrap", maxWidth: "100%" } });
  const grid = el("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "16px", marginTop: "16px" } });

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
      grid.replaceChildren(el("div", { class: "empty", style: { gridColumn: "1 / -1", textAlign: "center", padding: "40px" } }, "Loading reusable elements from database..."));
      return;
    }
    const items = reusable.list(selectedCat).filter((it) => !query || it.name.toLowerCase().includes(query));
    if (!items.length) {
      grid.replaceChildren(el("div", { class: "empty", style: { gridColumn: "1 / -1", textAlign: "center", padding: "40px" } }, "No reusable elements found in this category. Upload assets or save them from generation results."));
      return;
    }

    grid.replaceChildren(...items.map((it) => {
      const isAudio = it.category === "audio";
      const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(it.url || "");
      const mediaNode = renderElementMedia(it);

      const card = el("div", {
        class: "m-item", tabindex: "0", role: "button",
        style: { background: "var(--panel)", border: "1px solid var(--line-2)", borderRadius: "12px", overflow: "hidden", display: "flex", flexDirection: "column", cursor: "pointer" },
        onclick: () => {
          openViewer([{ kind: "example", type: isAudio ? "audio" : isVideo ? "video" : "image", full: it.url, app: "elements", values: it.meta }], `ex:${it.id}`);
        },
      },
      mediaNode,
      el("div", { style: { padding: "12px", display: "flex", flexDirection: "column", gap: "6px", flex: 1 } },
        el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" } },
          el("b", { style: { fontSize: "14px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1 } }, it.name),
          el("span", { class: "tag dark", style: { textTransform: "uppercase" } }, it.category)),
        el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" } },
          el("small", { class: "dim" }, `${new Date(it.created).toLocaleDateString()} · ${it.storage_type === "runware" ? "Runware" : "FTP"}`),
          el("button", {
            class: "mini btn ghost danger", type: "button", title: "Delete",
            onclick: (e) => { e.stopPropagation(); reusable.remove(it.id); drawGrid(); },
          }, icon("trash")))));
      return card;
    }));
  }

  const off = reusable.on(() => drawGrid());
  reusable.load(true).catch(() => {});
  drawPills();
  drawGrid();

  const page = el("div", { class: "page", style: { padding: "clamp(16px, 3vw, 32px)", maxWidth: "1400px", margin: "0 auto", boxSizing: "border-box", overflowX: "hidden" } },
    uploadInput,
    el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" } },
      el("div", {},
        el("h1", { class: "display", style: { margin: 0, fontSize: "clamp(22px, 3vw, 36px)" } }, "Global Reusable Elements"),
        el("p", { class: "dim", style: { margin: "4px 0 0", fontSize: "13px" } }, "Saved songs, characters, wardrobe, environments and media synced to MySQL across all studios.")),
      el("button", { class: "btn lime small", type: "button", onclick: () => uploadInput.click() }, icon("upload"), "Upload Asset")),
    el("div", { style: { display: "flex", gap: "10px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", marginBottom: "16px" } },
      pills, searchInput),
    grid);

  return {
    node: page,
    active: "elements",
    dispose: () => { off(); },
  };
}
