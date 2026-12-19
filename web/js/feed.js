// Generation history feed backed by MySQL (/api/runs.php) and Runware (/api/generate.php).
import { el, icon, fmtSeconds, masonry, toast, apiHeaders, getGuestId } from "./util.js";
import { t, ago } from "./i18n.js";
import { byId, promptInput } from "./catalog.js";
import { entryItem, thumb, downloadName } from "./media.js";

const TERMINAL = new Set(["succeeded", "failed", "canceled", "expired", "lost"]);
export const isDone = (e) => TERMINAL.has(e.status);

/** Set by main.js so cards can call into the workspace and the viewer without import cycles. */
export const hooks = { open: null, recreate: null, retry: null, compare: null };

function mapDbStatus(status) {
  const s = String(status || "").toLowerCase();
  if (s === "completed" || s === "succeeded") return "succeeded";
  if (s === "failed" || s === "error") return "failed";
  if (s === "cancelled" || s === "canceled") return "canceled";
  if (s === "queued" || s === "starting") return "starting";
  return "running";
}

function mapRunRowToEntry(r) {
  const meta = r.metadata && typeof r.metadata === "object" ? r.metadata : {};
  const appId = r.app_id || meta.app || meta.app_id || "create-image";
  const status = mapDbStatus(r.status);
  const type = r.type || "image";
  const ext = type === "video" ? "mp4" : type === "audio" ? "mp3" : "png";
  const resultUrl = r.result_url || "";
  const outputs = status === "succeeded" && resultUrl
    ? [{ type, url: resultUrl, name: `${appId}-${r.id}.${ext}` }]
    : [];
  const inputs = Array.isArray(meta.inputs) ? meta.inputs : [];
  const firstPreview = inputs.find((i) => i.type === "image" && i.url)?.url || null;

  return {
    id: r.id,
    app: appId,
    status,
    created: r.created_at || new Date().toISOString(),
    started: r.created_at || new Date().toISOString(),
    preset: meta.preset || null,
    model_id: r.model || null,
    model_name: r.model || null,
    media_uuid: r.media_uuid || null,
    taskUUID: meta.taskUUID || null,
    values: meta.values || (r.prompt ? { prompt: r.prompt } : {}),
    inputs,
    outputs,
    progress: status === "succeeded" ? { value: 1, step: 4, steps: 4 } : { value: 0.4, step: 2, steps: 4 },
    seconds: meta.seconds || 4,
    total: meta.seconds || 4,
    preview: firstPreview,
    error: r.error_message ? { message: r.error_message } : null,
  };
}

class Feed {
  constructor() {
    this.entries = new Map();
    this.listeners = new Set();
    this.timers = new Map();
    this.loaded = new Set();
    this._loadingPromise = null;

    if (typeof window !== "undefined") {
      window.addEventListener("auth-change", () => {
        this.entries.clear();
        this.loaded.clear();
        this.load(null, true).catch(() => {});
      });
    }
  }

  isLoaded(app) { return this.loaded.has("*") || this.loaded.has(app ?? "*"); }

  async load(app, force = false) {
    if (this._loadingPromise && !force) return this._loadingPromise;
    if (!force && this.loaded.has("*")) {
      this.loaded.add(app ?? "*");
      this.emit();
      return;
    }

    const p = (async () => {
      try {
        const res = await fetch(`/api/runs.php?guest_id=${encodeURIComponent(getGuestId())}`, {
          headers: apiHeaders(),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = await res.json();
        if (Array.isArray(rows)) {
          for (const r of rows) {
            if (!r?.id) continue;
            const entry = mapRunRowToEntry(r);
            this.entries.set(entry.id, entry);
            if (!isDone(entry) && entry.taskUUID && !this.timers.has(entry.id)) {
              this._startPolling(entry.id, entry.taskUUID);
            }
          }
        }
        this.loaded.add("*");
        if (app) this.loaded.add(app);
        this.emit();
      } catch (err) {
        this.loaded.add("*");
        if (app) this.loaded.add(app);
        this.emit();
        throw err;
      } finally {
        this._loadingPromise = null;
      }
    })();

    this._loadingPromise = p;
    return p;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn(); }

  list(app) {
    return [...this.entries.values()]
      .filter((e) => !app || e.app === app)
      .sort((a, b) => Date.parse(b.created || 0) - Date.parse(a.created || 0));
  }

  get(id) { return this.entries.get(id); }
  active() { return [...this.entries.values()].filter((e) => !isDone(e)); }

  _startPolling(runId, taskUUID) {
    if (this.timers.has(runId)) clearInterval(this.timers.get(runId));
    let attempts = 0;
    const maxAttempts = 90; // ~3.7 minutes max

    const interval = setInterval(async () => {
      attempts++;
      const cur = this.entries.get(runId);
      if (!cur || isDone(cur) || attempts > maxAttempts) {
        clearInterval(interval);
        this.timers.delete(runId);
        if (cur && !isDone(cur) && attempts > maxAttempts) {
          cur.status = "failed";
          cur.error = { message: "Generation timed out waiting for Runware completion." };
          this.emit();
        }
        return;
      }

      try {
        const res = await fetch(
          `/api/generate.php?action=status&taskUUID=${encodeURIComponent(taskUUID)}&run_id=${encodeURIComponent(runId)}&guest_id=${encodeURIComponent(getGuestId())}`,
          { headers: apiHeaders() }
        );
        const data = await res.json();
        const fresh = this.entries.get(runId);
        if (!fresh || isDone(fresh)) {
          clearInterval(interval);
          this.timers.delete(runId);
          return;
        }

        if (data?.status === "succeeded" && data?.result_url) {
          clearInterval(interval);
          this.timers.delete(runId);
          const outType = fresh.outputs?.[0]?.type || byId.get(fresh.app)?.outputs?.[0]?.type || byId.get(fresh.app)?.example?.type || "image";
          const ext = outType === "video" ? "mp4" : outType === "audio" ? "mp3" : "png";
          fresh.status = "succeeded";
          fresh.progress = { value: 1, step: 4, steps: 4 };
          fresh.media_uuid = data.media_uuid || fresh.media_uuid || null;
          fresh.outputs = [{ type: outType, url: data.result_url, name: `${fresh.app}-${runId}.${ext}` }];
          this.emit();
        } else if (data?.status === "failed" || data?.success === false) {
          clearInterval(interval);
          this.timers.delete(runId);
          fresh.status = "failed";
          fresh.error = { message: data?.error || "Generation failed" };
          this.emit();
        } else {
          fresh.status = "running";
          const nextProg = Math.min(0.92, (fresh.progress?.value || 0.35) + 0.08);
          fresh.progress = { value: nextProg, step: 3, steps: 4 };
          this.emit();
        }
      } catch {
        // tolerate transient network hiccup and retry on next tick
      }
    }, 2500);

    this.timers.set(runId, interval);
  }

  waitFor(id, timeoutMs = 180000) {
    const existing = this.entries.get(id);
    if (existing && isDone(existing)) {
      if (existing.status === "succeeded") return Promise.resolve(existing);
      return Promise.reject(new Error(existing.error?.message || `Generation ${existing.status}`));
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error("Generation timed out"));
      }, timeoutMs);
      const off = this.on(() => {
        const cur = this.entries.get(id);
        if (!cur) return;
        if (isDone(cur)) {
          clearTimeout(timer);
          off();
          if (cur.status === "succeeded") resolve(cur);
          else reject(new Error(cur.error?.message || `Generation ${cur.status}`));
        }
      });
    });
  }

  async run(appId, payload) {
    const app = byId.get(appId);
    const values = { ...(payload?.values || {}) };
    if (values.seed === -1 || values.seed === undefined) {
      values.seed = Math.floor(100000 + Math.random() * 899999);
    }
    const inputs = Array.isArray(payload?.inputs) ? payload.inputs : [];
    const preset = payload?.preset || null;
    const modelId = payload?.model_id || app?.available_models?.[0]?.id || "runware:400@2";
    const modelName = app?.available_models?.find((m) => m.id === modelId)?.name || modelId;

    const id = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const outType = app?.outputs?.[0]?.type || app?.example?.type || (app?.section === "audio" ? "audio" : app?.section === "video" ? "video" : "image");
    const promptInp = app ? promptInput(app) : null;
    const promptVal = (promptInp ? String(values[promptInp.id] ?? "") : String(values.prompt ?? "")).trim();
    const firstInputImg = inputs.find((i) => i.type === "image" && i.url)?.url || null;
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
      progress: { value: 0.2, step: 1, steps: 4 },
      seconds: app?.example?.seconds || (outType === "video" ? 25 : 4),
      total: app?.example?.seconds || (outType === "video" ? 25 : 4),
      preview: firstInputImg || null,
      error: null,
    };

    this.entries.set(id, entry);
    this.emit();

    try {
      const res = await fetch("/api/generate.php", {
        method: "POST",
        headers: apiHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          run_id: id,
          app_id: appId,
          type: outType,
          model_id: modelId,
          prompt: promptVal,
          values,
          inputs,
          preset,
          guest_id: getGuestId(),
        }),
      });

      const data = await res.json().catch(() => null);
      const cur = this.entries.get(id);
      if (!cur) return entry;

      if (data?.credits_remaining != null) {
        try {
          const uStr = localStorage.getItem("flontmie_user");
          if (uStr) {
            const u = JSON.parse(uStr);
            u.credits = Number(data.credits_remaining);
            localStorage.setItem("flontmie_user", JSON.stringify(u));
          }
        } catch {}
      }

      if (!res.ok || !data?.success) {
        cur.status = "failed";
        cur.error = { message: data?.error || `Generation failed (HTTP ${res.status})` };
        this.emit();
        throw new Error(cur.error.message);
      }

      if (data.status === "succeeded" && data.result_url) {
        cur.status = "succeeded";
        cur.model_id = data.model || cur.model_id;
        cur.media_uuid = data.media_uuid || null;
        cur.progress = { value: 1, step: 4, steps: 4 };
        cur.outputs = [{ type: data.type || outType, url: data.result_url, name: `${appId}-${id}.${ext}` }];
        this.emit();
        return cur;
      }

      if (data.status === "running" && data.taskUUID) {
        cur.status = "running";
        cur.taskUUID = data.taskUUID;
        cur.model_id = data.model || cur.model_id;
        cur.progress = { value: 0.4, step: 2, steps: 4 };
        this.emit();
        this._startPolling(id, data.taskUUID);
        return cur;
      }

      cur.status = "failed";
      cur.error = { message: data?.error || "Unexpected Runware response" };
      this.emit();
      return cur;
    } catch (err) {
      const cur = this.entries.get(id);
      if (cur && !isDone(cur)) {
        cur.status = "failed";
        cur.error = { message: err?.message || "Generation request failed" };
        this.emit();
      }
      throw err;
    }
  }

  async remove(id) {
    const tmr = this.timers.get(id);
    if (tmr) clearInterval(tmr);
    this.timers.delete(id);
    const prev = this.entries.get(id);
    this.entries.delete(id);
    this.emit();

    try {
      const res = await fetch(`/api/runs.php?id=${encodeURIComponent(id)}&guest_id=${encodeURIComponent(getGuestId())}`, {
        method: "DELETE",
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (prev) {
        this.entries.set(id, prev);
        this.emit();
      }
      throw err;
    }
  }

  async cancel(id) {
    const tmr = this.timers.get(id);
    if (tmr) clearInterval(tmr);
    this.timers.delete(id);
    const cur = this.entries.get(id);
    if (cur && !isDone(cur)) {
      cur.status = "canceled";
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
