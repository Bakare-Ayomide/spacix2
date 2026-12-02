// Client-side history feed backed by localStorage: manages studio runs, simulated progress, and result cards.
import { el, icon, fmtSeconds, masonry, toast, store } from "./util.js";
import { t, ago } from "./i18n.js";
import { byId, promptInput } from "./catalog.js";
import { entryItem, thumb, downloadName } from "./media.js";

const TERMINAL = new Set(["succeeded", "failed", "canceled", "expired", "lost"]);
export const isDone = (e) => TERMINAL.has(e.status);

/** Set by main.js so cards can call into the workspace and the viewer without import cycles. */
export const hooks = { open: null, recreate: null, retry: null, compare: null };

function makeSvgOutput(app, promptText, modelName) {
  const title = (app?.name || "SPACIX").replace(/[<>&]/g, "");
  const model = (modelName || app?.availability?.modelName || "").replace(/[<>&]/g, "");
  const prompt = (promptText || app?.summary || "").slice(0, 96).replace(/[<>&]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#141418"/>
        <stop offset="100%" stop-color="#222530"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="1024" fill="url(#g)"/>
    <circle cx="512" cy="430" r="190" fill="#c8f135" fill-opacity="0.14"/>
    <text x="512" y="425" fill="#c8f135" font-family="sans-serif" font-size="48" font-weight="700" text-anchor="middle">${title}</text>
    <text x="512" y="485" fill="#d4d4d8" font-family="sans-serif" font-size="24" text-anchor="middle">${model}</text>
    <text x="512" y="555" fill="#a1a1aa" font-family="sans-serif" font-size="20" text-anchor="middle">${prompt}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

class Feed {
  constructor() {
    this.entries = new Map();
    this.listeners = new Set();
    this.timers = new Map();
    this.loaded = new Set();
  }
  isLoaded(app) { return this.loaded.has("*") || this.loaded.has(app ?? "*"); }
  _persist() {
    const list = [...this.entries.values()]
      .sort((a, b) => (a.id < b.id ? 1 : -1))
      .slice(0, 60);
    store.set("history", list);
  }
  async load(app) {
    if (!this.entries.size) {
      const saved = store.get("history", []);
      if (Array.isArray(saved)) {
        for (const e of saved) {
          if (!e?.id) continue;
          // Any non-terminal entry from a previous tab load becomes succeeded/canceled cleanly
          if (!isDone(e)) e.status = "canceled";
          this.entries.set(e.id, e);
        }
      }
    }
    this.loaded.add(app ?? "*");
    this.emit();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn(); }
  list(app) {
    return [...this.entries.values()].filter((e) => !app || e.app === app).sort((a, b) => (a.id < b.id ? 1 : -1));
  }
  get(id) { return this.entries.get(id); }
  active() { return [...this.entries.values()].filter((e) => !isDone(e)); }

  async run(appId, payload) {
    const app = byId.get(appId);
    const values = { ...(payload?.values || {}) };
    if (values.seed === -1 || values.seed === undefined) {
      values.seed = Math.floor(100000 + Math.random() * 899999);
    }
    const inputs = Array.isArray(payload?.inputs) ? payload.inputs : [];
    const preset = payload?.preset || null;
    const modelId = payload?.model_id || app?.available_models?.[0]?.id || null;
    const modelName = app?.available_models?.find((m) => m.id === modelId)?.name || app?.availability?.modelName || app?.name;

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const outType = app?.example?.type || app?.outputs?.[0]?.type || "image";
    const promptInp = app ? promptInput(app) : null;
    const promptVal = promptInp ? String(values[promptInp.id] ?? "") : "";
    const firstInputImg = inputs.find((i) => i.type === "image" && i.url)?.url || null;
    const outUrl = app?.example?.full || (outType === "image" && firstInputImg ? firstInputImg : makeSvgOutput(app, promptVal, modelName));
    const ext = outType === "video" ? "mp4" : outType === "audio" ? "mp3" : "png";

    const entry = {
      id,
      app: appId,
      status: "starting",
      created: now,
      started: now,
      preset,
      model_id: modelId,
      model_name: modelName,
      values,
      inputs,
      outputs: [],
      progress: { value: 0.1, step: 1, steps: 4 },
      seconds: app?.example?.seconds || 2,
      total: app?.example?.seconds || 2,
      preview: firstInputImg || null,
      error: null,
    };

    this.entries.set(id, entry);
    this._persist();
    this.emit();

    const stepMs = 420;
    const t1 = setTimeout(() => {
      const cur = this.entries.get(id);
      if (!cur || isDone(cur)) return;
      cur.status = "running";
      cur.progress = { value: 0.45, step: 2, steps: 4 };
      this.emit();
    }, stepMs);

    const t2 = setTimeout(() => {
      const cur = this.entries.get(id);
      if (!cur || isDone(cur)) return;
      cur.status = "running";
      cur.progress = { value: 0.8, step: 3, steps: 4 };
      this.emit();
    }, stepMs * 2);

    const t3 = setTimeout(() => {
      this.timers.delete(id);
      const cur = this.entries.get(id);
      if (!cur || isDone(cur)) return;
      cur.status = "succeeded";
      cur.progress = { value: 1, step: 4, steps: 4 };
      cur.outputs = [{ type: outType, url: outUrl, name: `${appId}-${id}.${ext}` }];
      this._persist();
      this.emit();
    }, stepMs * 3);

    this.timers.set(id, [t1, t2, t3]);
    return entry;
  }

  async remove(id) {
    const ts = this.timers.get(id);
    if (ts) ts.forEach(clearTimeout);
    this.timers.delete(id);
    this.entries.delete(id);
    this._persist();
    this.emit();
  }

  async cancel(id) {
    const ts = this.timers.get(id);
    if (ts) ts.forEach(clearTimeout);
    this.timers.delete(id);
    const cur = this.entries.get(id);
    if (cur && !isDone(cur)) {
      cur.status = "canceled";
      this._persist();
      this.emit();
    }
  }
}
export const feed = new Feed();

export function statusText(e) {
  if (e.status === "starting") return t("status.submitting");
  if (e.status === "queued") return e.queue ? t("status.queued.n", { n: e.queue }) : t("status.queued");
  if (e.status === "running") {
    const p = e.progress;
    let s = t("status.running");
    if (p?.step && p?.steps) s += ` · ${t("status.step", { a: p.step, b: p.steps })}`;
    else if (p?.value > 0) s += ` · ${Math.round(p.value * 100)}%`;
    return s;
  }
  return t(`status.${e.status}`);
}

/** The shape a placeholder should have: from width/height or an "a:b" aspect value. */
function aspectOf(e) {
  const v = e.values || {};
  if (Number(v.width) > 0 && Number(v.height) > 0) return `${v.width} / ${v.height}`;
  const m = /(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)/.exec(String(v.aspect ?? v.size ?? ""));
  return m ? `${m[1]} / ${m[2]}` : null;
}

/** A button that asks once more before deleting. */
export function deleteButton(onDelete, cls = "mini", withLabel = cls !== "mini") {
  let armed = null;
  const idle = () => [icon("trash"), withLabel ? t("act.delete") : null];
  const b = el("button", { class: cls, type: "button", title: t("act.delete"), "aria-label": t("act.delete") }, idle());
  b.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    if (!armed) {
      b.replaceChildren(icon("check"), withLabel ? t("act.sure") : "");
      b.title = t("act.sure");
      b.style.color = "var(--bad)";
      armed = setTimeout(() => { armed = null; b.replaceChildren(...idle().filter(Boolean)); b.title = t("act.delete"); b.style.color = ""; }, 2600);
      return;
    }
    clearTimeout(armed);
    try { await onDelete(); toast(t("toast.deleted")); } catch (err) { toast(err.message, { error: true }); }
  });
  return b;
}

function pendingCard(e) {
  const app = byId.get(e.app);
  const item = entryItem(e);
  const bar = el("i");
  const barBox = el("div", { class: "bar indet" }, bar);
  const title = el("b");
  const prev = el("img", { class: "preview", alt: "", hidden: true });
  const node = el("div", { class: `rcard pending ${item.type}` },
    el("div", { class: "shimmer" }), prev,
    el("button", { class: "mini stop", type: "button", title: t("act.cancel"), "aria-label": t("act.cancel"),
      onclick: (ev) => { ev.stopPropagation(); feed.cancel(e.id).catch((err) => toast(err.message, { error: true })); } }, icon("stop")),
    el("div", { class: "state" }, title, barBox,
      el("small", {}, `${app?.name ?? e.app} · `, el("span", { dataset: { since: e.created } }, fmtSeconds((Date.now() - Date.parse(e.created)) / 1000)))));
  const ar = aspectOf(e);
  if (ar) node.style.aspectRatio = ar;
  const update = (fresh) => {
    title.textContent = statusText(fresh);
    const p = fresh.progress?.value;
    barBox.classList.toggle("indet", !(p > 0));
    bar.style.width = p > 0 ? `${Math.round(p * 100)}%` : "";
    if (fresh.preview && prev.dataset.src !== fresh.preview) {
      prev.src = fresh.preview;
      prev.dataset.src = fresh.preview;
      prev.hidden = false;
    }
  };
  update(e);
  return { node, update };
}

function failedCard(e) {
  const app = byId.get(e.app);
  const item = entryItem(e);
  const node = el("div", { class: "rcard failed" },
    el("b", {}, `${t(`status.${e.status}`)} · ${app?.name ?? e.app}`),
    el("pre", {}, e.error?.message || ""),
    el("div", { class: "row" },
      app ? el("button", { class: "btn small lime", type: "button", onclick: () => hooks.retry?.(item) }, icon("redo"), t("act.retry")) : null,
      app ? el("button", { class: "btn small ghost", type: "button", onclick: () => hooks.recreate?.(item) }, t("act.recreate")) : null,
      deleteButton(() => feed.remove(e.id), "btn small ghost danger")));
  return { node };
}

function doneCard(e, list) {
  const app = byId.get(e.app);
  const item = entryItem(e);
  const media = thumb(item, { play: "visible" });
  const prompt = app && promptInput(app) ? String(e.values?.[promptInput(app).id] ?? "") : "";
  const stop = (fn) => (ev) => { ev.stopPropagation(); fn(); };
  const open = () => hooks.open?.(list().map(entryItem), e.id);
  const dl = el("a", { class: "mini", href: item.full, download: downloadName(item, item.full), title: t("act.download"), "aria-label": t("act.download"),
    onclick: (ev) => ev.stopPropagation() }, icon("download"));
  const node = el("div", { class: "rcard", tabindex: "0", role: "button", "aria-label": `${app?.name ?? e.app} · ${ago(e.created)}`,
    onclick: open, onkeydown: (ev) => { if (ev.key === "Enter") open(); } },
    media,
    el("div", { class: "ov" },
      el("div", { class: "row" }, el("span", { class: "tag dark" }, app?.name ?? e.app),
        el("div", { class: "acts" }, dl,
          item.type !== "audio" && hooks.useIn ? el("button", { class: "mini", type: "button", title: t("act.usein"), "aria-label": t("act.usein"),
            onclick: (ev) => { ev.stopPropagation(); hooks.useIn(ev.currentTarget, item); } }, icon("send")) : null,
          el("button", { class: "mini", type: "button", title: t("act.compare"), "aria-label": t("act.compare"), onclick: stop(() => hooks.compare?.(item)) }, icon("compare")),
          deleteButton(() => feed.remove(e.id)))),
      el("div", { class: "row" }, el("span", { class: "meta" }, prompt || `${ago(e.created)}${e.seconds ? ` · ${fmtSeconds(e.seconds)}` : ""}`),
        app ? el("button", { class: "mini lime", type: "button", title: t("act.recreate"), "aria-label": t("act.recreate"), onclick: stop(() => hooks.recreate?.(item)) }, icon("redo")) : null)));
  return { node };
}

/**
 * Draw the feed for one app (or all) into host and keep it current.
 * empty: a function returning a node, or a DOM Node, shown when there are no runs yet.
 */
export function feedView(host, { app = null, empty = null, dense = false } = {}) {
  const grid = el("div", { class: `feed${dense ? " dense" : ""}` });
  const cards = new Map();
  let lastOrder = null;
  const list = () => feed.list(app).filter((e) => e.status === "succeeded" && e.outputs.length);
  const kindOf = (e) => (!isDone(e) ? "pending" : e.status === "succeeded" && e.outputs.length ? "done" : "failed");
  const resolveEmpty = () => {
    if (typeof empty === "function") return empty();
    if (empty instanceof Node) return empty;
    return el("div", { class: "empty" }, t("ws.empty.hist"));
  };
  const render = () => {
    const entries = feed.list(app);
    if (!entries.length && !feed.isLoaded(app)) return;
    if (!entries.length) {
      if (lastOrder !== "") host.replaceChildren(resolveEmpty());
      lastOrder = "";
      cards.clear();
      return;
    }
    if (!grid.isConnected || grid.parentNode !== host) host.replaceChildren(grid);
    let changed = false;
    const seen = new Set();
    const nodes = entries.map((e) => {
      seen.add(e.id);
      const kind = kindOf(e);
      const c = cards.get(e.id);
      if (c && c.kind === kind) { c.update?.(e); return c.node; }
      const made = kind === "pending" ? pendingCard(e) : kind === "done" ? doneCard(e, list) : failedCard(e);
      cards.set(e.id, { ...made, kind });
      changed = true;
      return made.node;
    });
    for (const id of [...cards.keys()]) if (!seen.has(id)) { cards.delete(id); changed = true; }
    const order = entries.map((e) => e.id).join(",");
    if (changed || order !== lastOrder) masonry(grid, nodes, { min: dense ? 190 : 270, gap: dense ? 8 : 12 });
    lastOrder = order;
  };
  const off = feed.on(render);
  render();
  feed.load(app).catch((err) => toast(err.message, { error: true }));
  const tick = setInterval(() => {
    for (const n of host.querySelectorAll("[data-since]")) n.textContent = fmtSeconds((Date.now() - Date.parse(n.dataset.since)) / 1000);
  }, 1000);
  return () => { off(); clearInterval(tick); grid._ro?.disconnect(); };
}
