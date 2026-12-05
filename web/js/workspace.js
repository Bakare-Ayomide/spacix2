// App workspace view: builds forms from app.json, handles uploads/painting/presets, submits client-side runs, and shows history/how-it-works.
import { el, icon, popover, closePopover, toast, clamp, fmtSeconds } from "./util.js";
import { t } from "./i18n.js";
import {
  apps, byId, layoutOf, familyOf, VIDEO_TABS, videoTabOf,
  tagline, estimate, iconOf, promptInput, draftsAllowed,
} from "./catalog.js";
import { exampleItem, thumb, hoverPlay, optionTile } from "./media.js";
import { feed, feedView } from "./feed.js";
import { openPainter, maskPreview } from "./paint.js";
import { needNode } from "./models.js";
import { flagButton, flags } from "./flags.js";
import { musicVideoStudio } from "./music-video.js";
import { reusable, openReusablePicker } from "./reusable.js";

const FILE_TYPES = new Set(["image", "video", "audio"]);
const isFile = (inp) => FILE_TYPES.has(inp.type);

// Pending state carried across route switches (recreate, useIn, loadExampleInto)
let pending = null;

async function fileToInputUrl(file) {
  if (file.type?.startsWith("image/") && file.size <= 1.5 * 1024 * 1024) {
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(URL.createObjectURL(file));
      reader.readAsDataURL(file);
    });
  }
  return URL.createObjectURL(file);
}

async function fetchAsFile(url, name = "input") {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const ext = url.split(/[?#]/)[0].split(".").pop() || "bin";
  const finalName = name.includes(".") ? name : `${name}.${ext}`;
  return new File([blob], finalName, { type: blob.type || "application/octet-stream" });
}

export function loadExampleInto(app) {
  const ex = exampleItem(app);
  pending = {
    appId: app.id,
    values: { ...(ex?.values || {}), ...(ex?.seed != null ? { seed: ex.seed } : {}) },
    inputs: ex?.inputs || [],
    run: false,
  };
  if (location.hash === `#/app/${app.id}`) location.replace(`#/app/${app.id}?ex=${Date.now()}`);
  else location.hash = `#/app/${app.id}`;
}

export function recreate(item, { run = false } = {}) {
  pending = {
    appId: item.app,
    values: { ...(item.values || {}), ...(item.seed != null ? { seed: item.seed } : {}) },
    preset: item.preset ?? null,
    inputs: item.inputs || [],
    run,
  };
  if (location.hash.startsWith(`#/app/${item.app}`)) {
    location.replace(`#/app/${item.app}?r=${Date.now()}`);
  } else {
    location.hash = `#/app/${item.app}`;
  }
}

export function useIn(anchor, item, done) {
  const mediaKind = item.type === "video" ? "video" : "image";
  const compatible = apps.filter((a) => a.inputs.some((i) => i.type === mediaKind && !i.paint));
  const preferredIds = mediaKind === "video"
    ? ["recast", "mixed-media", "upscale-video", "smooth", "reframe", "extend-video", "vfx-day-to-night", "dub"]
    : ["video", "relight", "edit", "upscale", "remove-bg", "effects", "morph", "angles", "camera-moves", "speak"];
  const top = preferredIds.map((id) => compatible.find((a) => a.id === id)).filter(Boolean);
  const topSet = new Set(top.map((a) => a.id));
  const rest = compatible.filter((a) => !topSet.has(a.id));

  const sendTo = (targetApp) => {
    const targetInput = targetApp.inputs.find((i) => i.type === mediaKind && !i.paint);
    if (!targetInput) return;
    pending = {
      appId: targetApp.id,
      values: {},
      inputs: [{ id: targetInput.id, file: item.full, name: `${item.app}.${mediaKind === "video" ? "mp4" : "png"}` }],
      run: false,
    };
    closePopover();
    done?.();
    toast(t("toast.sent", { app: targetApp.name }));
    if (location.hash.startsWith(`#/app/${targetApp.id}`)) location.replace(`#/app/${targetApp.id}?u=${Date.now()}`);
    else location.hash = `#/app/${targetApp.id}`;
  };

  const row = (a) => el("button", { class: "opt", type: "button", onclick: () => sendTo(a) },
    el("span", { class: "thumb" }, exampleItem(a) ? thumb(exampleItem(a), { play: "none" }) : icon(iconOf(a))),
    el("span", { class: "two" }, el("b", {}, a.name), el("small", {}, tagline(a))));

  const content = el("div", { class: "usein" },
    el("h4", {}, t("act.usein")),
    ...top.map(row),
    rest.length ? el("details", {},
      el("summary", {}, t("usein.more", { n: rest.length })),
      ...rest.map(row)) : null);

  popover(anchor, content, { align: "end" });
}

export function workspaceView(appId) {
  const app = byId.get(appId);
  if (!app) {
    return {
      node: el("div", { class: "page" }, el("div", { class: "empty" }, `Unknown app: ${appId}`)),
      app: null,
    };
  }
  if (appId === "music-video") return musicVideoStudio(app);

  const layout = layoutOf(app);
  const values = {};
  const files = {};
  const previews = new Map();
  let presetId = null;
  let selectedModelId = app.available_models?.[0]?.id || null;
  let activeTab = "history";
  let dense = false;
  let submitting = false;
  let count = 1;
  let lastSeed = null;

  // Initial defaults
  for (const inp of app.inputs) {
    if (isFile(inp)) continue;
    if (inp.default !== undefined) values[inp.id] = inp.default;
    else if (inp.type === "select" && inp.multiple) values[inp.id] = [];
    else if (inp.type === "select" && inp.options?.length) values[inp.id] = inp.options[0].value;
    else if (inp.type === "toggle") values[inp.id] = false;
  }

  // Option from URL ?opt=input:value
  const optMatch = /\?opt=([^&]+)/.exec(location.hash);
  if (optMatch) {
    const [inpId, val] = decodeURIComponent(optMatch[1]).split(":");
    const inp = app.inputs.find((i) => i.id === inpId);
    if (inp) values[inpId] = val;
  }

  // Consume pending state from recreate / useIn / loadExampleInto
  const loadJob = pending && pending.appId === app.id ? pending : null;
  if (loadJob) {
    pending = null;
    Object.assign(values, loadJob.values || {});
    if (loadJob.preset) presetId = loadJob.preset;
  }

  const cleanups = [];
  const mainBody = el("div", { style: { display: "grid", gap: "14px", flex: 1, minHeight: 0 } });
  const fieldUpdaters = new Map();

  function setFile(inputId, file) {
    const prevUrl = previews.get(inputId);
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    if (file) {
      files[inputId] = file;
      previews.set(inputId, URL.createObjectURL(file));
    } else {
      delete files[inputId];
      previews.delete(inputId);
      // Clear any mask painted over this image
      for (const inp of app.inputs) {
        if (inp.paint === inputId) setFile(inp.id, null);
      }
    }
    fieldUpdaters.get(inputId)?.();
    for (const inp of app.inputs) {
      if (inp.paint === inputId) fieldUpdaters.get(inp.id)?.();
    }
  }

  cleanups.push(() => {
    for (const u of previews.values()) URL.revokeObjectURL(u);
    previews.clear();
  });

  // Switcher popover for familyOf(app)
  function openFamilyPicker(anchor) {
    const fam = familyOf(app);
    const list = el("div", {},
      el("h4", {}, t("ws.change")),
      ...fam.map((a) => {
        const ex = exampleItem(a);
        return el("a", {
          class: "opt", href: `#/app/${a.id}`, "aria-selected": String(a.id === app.id),
          onclick: () => closePopover(),
        },
        el("span", { class: "thumb" }, ex ? thumb(ex, { play: "none" }) : icon(iconOf(a))),
        el("span", { class: "two" }, el("b", {}, a.name), el("small", {}, tagline(a))),
        el("span", { class: "chk" }, icon("check")));
      }));
    popover(anchor, list);
  }

  const CAMERA_MOVEMENTS = [
    { name: "Snorricam", value: "Snorricam", tag: "#SNORRICAM", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/41f533bc-e56a-4807-9966-1b7f487a6fa4.mp4" },
    { name: "Robot Arm", value: "Robot Arm", tag: "#ROBOT_ARM", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/9be4a814-7030-416f-9e02-4d99dd92b9b2.mp4" },
    { name: "Tilt Down", value: "Tilt Down", tag: "#TILT_DOWN", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/551af919-f1f4-4d5e-8eef-1ac88295bd5d.mp4" },
    { name: "Tilt Up", value: "Tilt Up", tag: "#TILT_UP", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/9ad89e82-805c-4f66-8ce4-80c401e075ff.mp4" },
    { name: "Rack Focus", value: "Rack Focus", tag: "#RACK_FOCUS", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/f86bd18a-e233-4d3f-bc1c-2e5c08c02c69.mp4" },
    { name: "POV", value: "POV", tag: "#POV_SHOT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/167fc048-db8a-4205-90ef-3712b355d0f6.mp4" },
    { name: "Pan Left", value: "Pan Left", tag: "#PAN_LEFT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/81867a75-9f71-4443-91f3-040569107597.mp4" },
    { name: "Pan Right", value: "Pan Right", tag: "#PAN_RIGHT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/5b9ad1d2-0e1c-4b68-85e5-5980a5a1e71d.mp4" },
    { name: "Crane Up", value: "Crane Up", tag: "#CRANE_UP", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/16c732d0-1478-4597-9a72-2f1bacebfb53.mp4" },
    { name: "Crane Down", value: "Crane Down", tag: "#CRANE_DOWN", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/6338e059-21f3-4504-92cc-d4eca0a52a3a.mp4" },
    { name: "Pedestal Up", value: "Pedestal Up", tag: "#PEDESTAL_UP", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/9d4269ee-cef4-40d4-affa-073c387efbd3.mp4" },
    { name: "Pedestal Down", value: "Pedestal Down", tag: "#PEDESTAL_DOWN", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/dcb7fe2a-486e-4550-a254-eaa5259c7221.mp4" },
    { name: "Handheld", value: "Handheld", tag: "#HANDHELD", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/40c95353-6037-4a00-a7ba-7dab09ef9e64.mp4" },
    { name: "Tracking", value: "Tracking", tag: "#TRACKING", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/ca7dc056-0e87-4398-b96d-cc59fae0024c.mp4" },
    { name: "Drone Orbit", value: "Drone Orbit", tag: "#DRONE_ORBIT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/14f5b72a-7202-41cc-8f35-cc468eab9db1.mp4" },
    { name: "Dolly Zoom", value: "Dolly Zoom", tag: "#DOLLY_ZOOM", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/8aa44e1d-32e8-4368-9a47-f40ffda77d5a.mp4" },
    { name: "Aerial Pullback", value: "Aerial Pullback", tag: "#AERIAL_PULLBACK", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/e6233943-40ee-4a82-88c5-052e262b7eff.mp4" },
    { name: "Static", value: "Static", tag: "#STATIC_CAMERA", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/a8449dc8-41ec-49fc-90f4-81d74d9f7066.mp4" },
    { name: "Bullet Time", value: "Bullet Time", tag: "#BULLET_TIME", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/4e24525e-b626-4ac0-a22a-2365fee28c2c.mp4" },
    { name: "Whip Pan", value: "Whip Pan", tag: "#WHIP_PAN", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/3b30b328-199f-456d-84c6-a4b20efcadf3.mp4" },
    { name: "Slow Zoom In", value: "Slow Zoom In", tag: "#SLOW_ZOOM_IN", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/fd673dee-53c4-4cfa-a7f5-9690c407cab8.mp4" },
    { name: "Slow Zoom Out", value: "Slow Zoom Out", tag: "#SLOW_ZOOM_OUT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/c2046a8a-831e-4aa2-a8b3-6a05e384b2c0.mp4" },
    { name: "Arc Left", value: "Arc Left", tag: "#ARC_LEFT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/052d0323-8a28-41ce-b7bc-db94e39580b9.mp4" },
    { name: "Slider Right", value: "Slider Right", tag: "#SLIDER_RIGHT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/47b73a55-9dc7-4826-b7ea-71d33c3793a3.mp4" },
    { name: "Slider Left", value: "Slider Left", tag: "#SLIDER_LEFT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/809b7c81-8ce9-4d6c-b042-dcb46cfb0e9b.mp4" },
    { name: "Crush Zoom", value: "Crush Zoom", tag: "#CRUSH_ZOOM", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/7e76d6a7-7360-4254-8c0c-7afbec20248a.mp4" },
    { name: "Helicopter Shot", value: "Helicopter Shot", tag: "#HELICOPTER_SHOT", url: "https://cdn.higgsfield.ai/cinema_studio_40_creative_controls/c5f97f2c-f96b-479c-a2ff-ae37e7d79b07.mp4" }
  ];

  function openCinematicCameraGallery(anchor, inp, onChange) {
    const movements = CAMERA_MOVEMENTS;

    const grid = el("div", { class: "cinematic-gallery-grid", style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "10px", maxHeight: "60vh", overflowY: "auto", padding: "4px" } });

    for (const mov of movements) {
      const isSelected = String(values[inp.id]) === String(mov.value);
      const card = el("button", {
        type: "button",
        class: `cinematic-card ${isSelected ? "selected" : ""}`,
        style: {
          position: "relative",
          background: "#16161a",
          border: isSelected ? "2px solid var(--accent)" : "1px solid var(--line-2)",
          borderRadius: "10px",
          overflow: "hidden",
          cursor: "pointer",
          display: "grid",
          gridTemplateRows: "88px auto",
          textAlign: "left",
          padding: 0,
          boxShadow: isSelected ? "0 0 0 2px rgba(56, 189, 248, 0.3)" : "none"
        }
      });

      const mediaWrap = el("div", { style: { position: "relative", width: "100%", height: "100%", background: "#0a0a0c" } });
      const vid = el("video", {
        src: `${mov.url}#t=0.1`,
        muted: true,
        loop: true,
        playsinline: true,
        preload: "metadata",
        style: { width: "100%", height: "100%", objectFit: "cover" }
      });
      mediaWrap.append(vid);

      card.onmouseenter = () => {
        vid.currentTime = 0;
        vid.play().catch(() => {});
      };
      card.onmouseleave = () => {
        vid.pause();
        vid.currentTime = 0.1;
      };
      card.ontouchstart = () => {
        if (vid.paused) {
          vid.play().catch(() => {});
        } else {
          vid.pause();
        }
      };

      const labelWrap = el("div", { style: { padding: "6px 8px", display: "flex", justifyContent: "space-between", alignItems: "center" } },
        el("span", { style: { fontSize: "11.5px", fontWeight: "600", color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, mov.name),
        isSelected ? el("span", { style: { fontSize: "9px", padding: "1px 4px", background: "var(--accent)", color: "#000", borderRadius: "3px", fontWeight: "750" } }, "Active") : null
      );

      card.onclick = () => {
        values[inp.id] = mov.value;
        closePopover();
        onChange();
        toast(`Camera Move: ${mov.name} selected`);
      };

      card.append(mediaWrap, labelWrap);
      grid.append(card);
    }

    const container = el("div", { style: { display: "grid", gap: "10px", width: "500px", maxWidth: "90vw" } },
      el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
        el("h4", { style: { margin: 0, fontSize: "15px", color: "#fff" } }, "Cinematic Camera Movements (27 Presets)"),
        el("small", { class: "dim" }, "Hover / tap to preview")
      ),
      grid
    );

    popover(anchor, container, { wide: true });
  }

  function openSelectPopover(anchor, inp, onChange) {
    if (inp.id === "camera") {
      openCinematicCameraGallery(anchor, inp, onChange);
      return;
    }
    if (inp.gallery) {
      const optShots = app.example?.options?.[inp.id] || {};
      const grid = el("div", { class: "fx-grid" }, ...(inp.options || []).map((opt) =>
        optionTile(opt, optShots[String(opt.value)] || null, {
          selected: String(values[inp.id]) === String(opt.value),
          play: "hover",
          flagKey: optShots[String(opt.value)] ? flags.key(app.id, inp.id, opt.value) : null,
          onPick: () => {
            values[inp.id] = opt.value;
            closePopover();
            onChange();
          },
        })));
      popover(anchor, el("div", {}, el("h4", {}, inp.label), grid), { wide: true });
      return;
    }

    if (inp.multiple) {
      const max = inp.multiple.max;
      const ordered = Boolean(inp.multiple.ordered);
      const wrap = el("div");
      const drawMulti = () => {
        const cur = Array.isArray(values[inp.id]) ? [...values[inp.id]] : [];
        const hint = max ? t(ordered ? "ws.multi.upto.ordered" : "ws.multi.upto", { n: max }) : "";
        wrap.replaceChildren(
          el("h4", {},
            inp.label,
            hint ? el("span", { class: "n" }, hint) : null,
            cur.length ? el("button", {
              class: "mini-link", type: "button",
              onclick: () => { values[inp.id] = []; drawMulti(); onChange(); },
            }, t("ws.multi.clear")) : null),
          el("div", { class: "multi-list" }, ...(inp.options || []).map((opt) => {
            const val = String(opt.value);
            const idx = cur.map(String).indexOf(val);
            const picked = idx >= 0;
            return el("button", {
              class: "opt", type: "button", "aria-pressed": String(picked),
              onclick: () => {
                if (picked) {
                  values[inp.id] = cur.filter((x) => String(x) !== val);
                } else {
                  if (max && cur.length >= max) { toast(t("ws.multi.max", { n: max }), { error: true }); return; }
                  values[inp.id] = [...cur, opt.value];
                }
                drawMulti();
                onChange();
              },
            },
            el("span", {}, opt.label),
            picked ? el("span", { class: "pick" }, ordered ? String(idx + 1) : icon("check")) : null);
          })));
      };
      drawMulti();
      popover(anchor, wrap);
      return;
    }

    popover(anchor, el("div", {},
      el("h4", {}, inp.label),
      ...(inp.options || []).map((opt) => el("button", {
        class: "opt", type: "button", "aria-selected": String(values[inp.id] === opt.value || String(values[inp.id]) === String(opt.value)),
        onclick: () => { values[inp.id] = opt.value; closePopover(); onChange(); },
      }, el("span", {}, opt.label), el("span", { class: "chk" }, icon("check"))))));
  }

  function selectDisplay(inp) {
    const v = values[inp.id];
    if (inp.multiple) {
      const list = Array.isArray(v) ? v : [];
      if (!list.length) return t("ws.none");
      const labels = list.map((x) => inp.options?.find((o) => String(o.value) === String(x))?.label ?? x);
      return labels.slice(0, 2).join(", ") + (labels.length > 2 ? ` +${labels.length - 2}` : "");
    }
    return inp.options?.find((o) => o.value === v || String(o.value) === String(v))?.label ?? String(v ?? "");
  }

  function renderFieldControl(inp, { compact = false } = {}) {
    const box = el("div", { class: "field" });
    const lbl = el("div", { class: "lbl" },
      el("span", {}, inp.label),
      !inp.required && !isFile(inp) ? el("small", {}, t("ws.optional")) : null);

    if (isFile(inp)) {
      const fileInput = el("input", {
        type: "file", hidden: true,
        accept: inp.type === "video" ? "video/*" : inp.type === "audio" ? "audio/*" : "image/*",
        onchange: () => { if (fileInput.files?.[0]) setFile(inp.id, fileInput.files[0]); fileInput.value = ""; },
      });

      const zone = el("div", { class: "drop", tabindex: "0", role: "button" });
      const drawDrop = async () => {
        const f = files[inp.id];
        const url = previews.get(inp.id);
        zone.className = "drop";
        if (inp.paint) zone.classList.add("paint");

        if (f && url) {
          zone.classList.add("has");
          let previewEl;
          if (inp.paint && previews.get(inp.paint)) {
            previewEl = await maskPreview(previews.get(inp.paint), f).catch(() => el("img", { src: url, alt: f.name }));
          } else if (inp.type === "video") {
            previewEl = el("video", { src: url, controls: true, muted: true, playsinline: true });
          } else if (inp.type === "audio") {
            previewEl = el("audio", { src: url, controls: true });
          } else {
            previewEl = el("img", { src: url, alt: f.name });
          }
          zone.replaceChildren(
            previewEl,
            el("span", { class: "fname" }, f.name),
            el("div", { class: "bar2" },
              el("button", {
                class: "mini", type: "button", title: inp.paint ? t("paint.edit") : t("ws.replace"),
                onclick: async (e) => {
                  e.stopPropagation();
                  if (inp.paint) {
                    const srcFile = files[inp.paint];
                    if (srcFile) {
                      const nextMask = await openPainter(srcFile, { mask: f, title: inp.label });
                      if (nextMask) setFile(inp.id, nextMask);
                    }
                  } else {
                    fileInput.click();
                  }
                },
              }, icon(inp.paint ? "redo" : "upload")),
              el("button", {
                class: "mini", type: "button", title: t("ws.remove"),
                onclick: (e) => { e.stopPropagation(); setFile(inp.id, null); },
              }, icon("x"))),
            fileInput);
          return;
        }

        const srcFile = inp.paint ? files[inp.paint] : null;
        if (inp.paint && !srcFile) zone.classList.add("off");
        const hintBits = [t("ws.drop.hint")];
        if (inp.limits?.max_mb) hintBits.push(t("ws.drop.mb", { mb: inp.limits.max_mb }));
        if (inp.limits?.seconds) hintBits.push(t("ws.drop.seconds", { a: inp.limits.seconds[0], b: inp.limits.seconds[1] }));

        zone.replaceChildren(
          inp.paint && previews.get(inp.paint) ? el("img", { src: previews.get(inp.paint), alt: "" }) : null,
          el("span", { class: "ic" }, icon(inp.paint ? "sliders" : inp.type)),
          el("b", {}, inp.paint ? t("paint.cta") : t(`ws.drop.${inp.type}`)),
          el("small", {}, inp.paint && !srcFile
            ? t("paint.first", { label: app.inputs.find((x) => x.id === inp.paint)?.label ?? inp.paint })
            : hintBits.join(" · ")),
          fileInput);
      };

      zone.onclick = async () => {
        if (inp.paint) {
          const srcFile = files[inp.paint];
          if (!srcFile) {
            toast(t("paint.first", { label: app.inputs.find((x) => x.id === inp.paint)?.label ?? inp.paint }), { error: true });
            return;
          }
          const mask = await openPainter(srcFile, { mask: files[inp.id] ?? null, title: inp.label });
          if (mask) setFile(inp.id, mask);
        } else {
          fileInput.click();
        }
      };
      zone.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zone.click(); } };
      zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
      zone.addEventListener("dragleave", () => zone.classList.remove("over"));
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("over");
        const f = e.dataTransfer.files?.[0];
        if (f && !inp.paint) setFile(inp.id, f);
      });

      fieldUpdaters.set(inp.id, drawDrop);
      drawDrop();
      box.append(lbl, zone);
      if (inp.help) box.append(el("p", { class: "help" }, inp.help));
      return box;
    }

    if (inp.type === "textarea") {
      const ta = el("textarea", {
        class: compact ? "short" : "",
        placeholder: inp.displayDefault ? t("ws.eg", { x: inp.displayDefault }) : t("ws.prompt.ph"),
        value: values[inp.id] ?? "",
        oninput: () => { values[inp.id] = ta.value; },
      });
      fieldUpdaters.set(inp.id, () => { ta.value = String(values[inp.id] ?? ""); });
      attachHashtagAutocomplete(ta, inp.id);
      box.append(lbl, ta);
    } else if (inp.type === "text") {
      const input = el("input", {
        type: "text",
        placeholder: inp.displayDefault ? t("ws.eg", { x: inp.displayDefault }) : "",
        value: values[inp.id] ?? "",
        oninput: () => { values[inp.id] = input.value; },
      });
      fieldUpdaters.set(inp.id, () => { input.value = String(values[inp.id] ?? ""); });
      box.append(lbl, input);
    } else if (inp.type === "slider" || inp.type === "number") {
      const min = inp.min ?? 0;
      const max = inp.max ?? 100;
      const step = inp.step ?? 1;
      const valNode = el("b", {}, String(values[inp.id] ?? min));
      const range = el("input", {
        type: "range", min: String(min), max: String(max), step: String(step),
        value: String(values[inp.id] ?? min),
        oninput: () => {
          const num = Number(range.value);
          values[inp.id] = num;
          valNode.textContent = String(num);
          range.style.setProperty("--p", `${clamp(((num - min) / Math.max(1e-6, max - min)) * 100, 0, 100)}%`);
        },
      });
      const sync = () => {
        const num = Number(values[inp.id] ?? min);
        range.value = String(num);
        valNode.textContent = String(num);
        range.style.setProperty("--p", `${clamp(((num - min) / Math.max(1e-6, max - min)) * 100, 0, 100)}%`);
      };
      sync();
      fieldUpdaters.set(inp.id, sync);
      box.append(el("div", { class: "range" }, el("div", { class: "top" }, el("span", {}, inp.label), valNode), range));
    } else if (inp.type === "seed") {
      const numIn = el("input", {
        type: "number", value: String(values[inp.id] ?? -1),
        oninput: () => { values[inp.id] = Number(numIn.value); },
      });
      const sync = () => { numIn.value = String(values[inp.id] ?? -1); };
      fieldUpdaters.set(inp.id, sync);
      box.append(lbl,
        el("div", { style: { display: "flex", gap: "6px", alignItems: "center" } },
          numIn,
          el("button", {
            class: "btn small ghost", type: "button", title: t("ws.seed.random"),
            onclick: () => { values[inp.id] = -1; sync(); },
          }, icon("dice")),
          lastSeed !== null ? el("button", {
            class: "btn small ghost", type: "button",
            onclick: () => { values[inp.id] = lastSeed; sync(); },
          }, t("ws.seed.reuse")) : null));
    } else if (inp.type === "toggle") {
      const cb = el("input", {
        type: "checkbox", checked: Boolean(values[inp.id]),
        onchange: () => { values[inp.id] = cb.checked; },
      });
      fieldUpdaters.set(inp.id, () => { cb.checked = Boolean(values[inp.id]); });
      box.append(el("label", { class: "togrow" },
        el("span", { class: "t" }, el("span", {}, inp.label), inp.help ? el("small", {}, inp.help) : null),
        el("span", { class: "switch" }, cb, el("i"))));
      return box;
    } else if (inp.type === "select") {
      const opts = inp.options || [];
      const shortSeg = !inp.multiple && !inp.gallery && inp.id !== "camera" && opts.length > 0 && opts.length <= 4
        && opts.every((o) => String(o.label).length <= 14);

      if (shortSeg) {
        const seg = el("div", { class: "seg" });
        const sync = () => {
          seg.replaceChildren(...opts.map((opt) => el("button", {
            type: "button",
            "aria-pressed": String(values[inp.id] === opt.value || String(values[inp.id]) === String(opt.value)),
            onclick: () => { values[inp.id] = opt.value; sync(); },
          }, opt.label)));
        };
        sync();
        fieldUpdaters.set(inp.id, sync);
        box.append(lbl, seg);
      } else {
        const valSpan = el("span", { class: "v" });
        const btn = el("button", {
          class: "selrow", type: "button",
          onclick: () => openSelectPopover(btn, inp, sync),
        }, valSpan, icon("chev"));
        const sync = () => {
          valSpan.textContent = selectDisplay(inp);
        };
        sync();
        fieldUpdaters.set(inp.id, sync);
        box.append(lbl, btn);
      }
    }

    if (inp.help) box.append(el("p", { class: "help" }, inp.help));
    return box;
  }

  function applyPreset(p) {
    presetId = presetId === p.id ? null : p.id;
    fieldUpdaters.get("__preset")?.();
  }

  function canRun() {
    if (app.availability && !app.availability.supported) return { ok: false, reason: needNode(app) };
    if (app.status === "draft" && !draftsAllowed) {
      return { ok: false, reason: el("span", {}, t("ws.draft")) };
    }
    const need = needNode(app);
    if (need) return { ok: false, reason: need };
    return { ok: true, reason: null };
  }

  async function submitRun() {
    if (submitting) return;
    const status = canRun();
    if (!status.ok) return;

    // Validate required fields client-side for immediate feedback
    for (const inp of app.inputs) {
      if (isFile(inp) && !files[inp.id]) {
        if (inp.required !== false) {
          toast(inp.paint ? t("paint.empty") : t("ws.need", { label: inp.label }), { error: true });
          return;
        }
      }
      if (!isFile(inp) && inp.required && !String(values[inp.id] ?? "").trim()) {
        toast(t("ws.needtext", { label: inp.label }), { error: true });
        return;
      }
    }

    submitting = true;
    try {
      const preparedInputs = [];
      for (const inp of app.inputs) {
        if (isFile(inp) && files[inp.id]) {
          const url = await fileToInputUrl(files[inp.id]);
          preparedInputs.push({ id: inp.id, type: inp.type, name: files[inp.id].name, url });
        }
      }

      for (let i = 0; i < count; i++) {
        const entry = await feed.run(app.id, {
          values: { ...values },
          inputs: preparedInputs,
          preset: presetId,
          model_id: selectedModelId,
        });
        if (entry.values?.seed != null) lastSeed = entry.values.seed;
      }
      toast(t("toast.started", { app: app.name }));
      if (activeTab !== "history") {
        activeTab = "history";
        drawMain();
      }
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      submitting = false;
    }
  }

  function modesSwitch() {
    if (!app.modes?.length) return null;
    return el("div", { class: "seg modes", role: "group", "aria-label": app.mode_label || "Mode" },
      ...app.modes.map((id) => {
        const other = byId.get(id);
        if (!other) return null;
        return el("button", {
          type: "button", "aria-pressed": String(id === app.id),
          onclick: () => { if (id !== app.id) location.hash = `#/app/${id}`; },
        }, icon(iconOf(other)), other.mode_label || other.name);
      }).filter(Boolean));
  }

  let syncRunUi = null;

  function generateButton({ wide = false } = {}) {
    const est = estimate(app);
    const runStatus = canRun();
    const costLabel = est ? fmtSeconds(est.seconds) : null;
    const btn = el("button", {
      class: `generate${wide ? " wide" : ""}`, type: "button",
      disabled: !runStatus.ok,
      title: est ? t("ws.est", { s: fmtSeconds(est.seconds) }) : null,
      onclick: submitRun,
    },
    icon("spark"),
    t("ws.generate"),
    costLabel ? el("span", { class: "cost" }, costLabel) : null);
    btn._syncRun = (ok) => { btn.disabled = !ok; };
    return btn;
  }

  function countControl() {
    const num = el("span", {}, String(count));
    const dec = el("button", {
      type: "button", "aria-label": "-",
      onclick: () => { if (count > 1) { count--; sync(); } },
    }, "−");
    const inc = el("button", {
      type: "button", "aria-label": "+",
      onclick: () => { if (count < 4) { count++; sync(); } },
    }, "+");
    const sync = () => {
      num.textContent = String(count);
      dec.disabled = count <= 1;
      inc.disabled = count >= 4;
    };
    sync();
    return el("div", { class: "count", title: t("ws.count") }, dec, num, inc);
  }

  // Context-aware Creative Control Categories for Image, Video, and Audio apps
  const IMAGE_CATEGORIES = [
    { id: "camera", name: "Camera Bodies", icon: "camera", items: [
        { name: "ARRI Alexa 35", tag: "#ARRI_ALEXA_35", desc: "Industry standard cinema camera", thumb: "https://upload.wikimedia.org/wikipedia/commons/8/8c/ARRI_Alexa_Mini_LF.png" },
        { name: "RED V-Raptor", tag: "#RED_V_RAPTOR", desc: "8K Vista Vision sensor", thumb: "https://upload.wikimedia.org/wikipedia/commons/f/f6/RED_Epic_Camera.png" },
        { name: "Sony Venice 2", tag: "#SONY_VENICE_2", desc: "Full-frame 8K cinema look", thumb: "https://upload.wikimedia.org/wikipedia/commons/4/4c/Sony_FX9.png" },
        { name: "Canon C500 Mk II", tag: "#CANON_C500_MK2", desc: "Cinematic color science", thumb: "https://upload.wikimedia.org/wikipedia/commons/3/37/Canon_EOS_C300_Mark_III.png" }
      ]
    },
    { id: "lens", name: "Lenses & Focal Lengths", icon: "eye", items: [
        { name: "Anamorphic 50mm", tag: "#ANAMORPHIC_50MM", desc: "Wide cinematic oval bokeh", thumb: "https://upload.wikimedia.org/wikipedia/commons/9/9d/Panavision_Anamorphic_Lens.png" },
        { name: "Prime 35mm f/1.8", tag: "#PRIME_35MM", desc: "Natural human eye perspective", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "Macro 100mm", tag: "#MACRO_100MM", desc: "Extreme close-up detail", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "Telephoto 200mm", tag: "#TELEPHOTO_200MM", desc: "Compressed background isolation", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" }
      ]
    },
    { id: "aperture", name: "Aperture & DOF", icon: "sliders", items: [
        { name: "f/1.2 Shallow DOF", tag: "#APERTURE_F_1_2", desc: "Dreamy background blur", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "f/2.8 Cinematic", tag: "#APERTURE_F_2_8", desc: "Balanced subject isolation", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "f/8 Deep Focus", tag: "#DEEP_FOCUS", desc: "Sharp foreground to background", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" }
      ]
    },
    { id: "lighting", name: "Lighting Setups", icon: "spark", items: [
        { name: "Volumetric Lighting", tag: "#VOLUMETRIC_LIGHTING", desc: "Atmospheric light beams", thumb: "https://upload.wikimedia.org/wikipedia/commons/9/95/Studio_lighting_spotlight.png" },
        { name: "Softbox Key", tag: "#SOFTBOX_KEY", desc: "Flattering diffused portrait light", thumb: "https://upload.wikimedia.org/wikipedia/commons/9/95/Studio_lighting_spotlight.png" },
        { name: "Rim Lighting", tag: "#RIM_LIGHTING", desc: "Edge separation glow", thumb: "https://upload.wikimedia.org/wikipedia/commons/9/95/Studio_lighting_spotlight.png" }
      ]
    },
    { id: "lut", name: "Color Grading & LUTs", icon: "check", items: [
        { name: "Kodak 2383 Print Film", tag: "#KODAK_2383_LUT", desc: "Classic Hollywood warm tone", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "Teal & Orange", tag: "#TEAL_ORANGE", desc: "Modern blockbuster color grade", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "Film Noir", tag: "#FILM_NOIR", desc: "High contrast monochrome", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" }
      ]
    },
    { id: "composition", name: "Composition & Angles", icon: "view", items: [
        { name: "Close-Up Shot", tag: "#CLOSE_UP", desc: "Intimate character focus", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "Wide Cinematic Shot", tag: "#WIDE_SHOT", desc: "Epic environmental scope", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "Low Angle", tag: "#LOW_ANGLE", desc: "Heroic powerful stature", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" }
      ]
    },
    { id: "stock", name: "Film Stocks & Formats", icon: "video", items: [
        { name: "35mm Film Stock", tag: "#FORMAT_35MM", desc: "Organic fine grain structure", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "IMAX 70mm", tag: "#FORMAT_IMAX", desc: "Massive resolution & clarity", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" }
      ]
    },
    { id: "filter", name: "Filters & Effects", icon: "spark", items: [
        { name: "Black Pro-Mist", tag: "#BLACK_PRO_MIST", desc: "Subtle highlight halation", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" },
        { name: "Anamorphic Streaks", tag: "#ANAMORPHIC_STREAKS", desc: "Horizontal lens flares", thumb: "https://upload.wikimedia.org/wikipedia/commons/5/50/Camera_lens_icon.png" }
      ]
    }
  ];

  const VIDEO_CATEGORIES = [
    {
      id: "movement", name: "Camera Movements (27)", icon: "video", items: CAMERA_MOVEMENTS
    },
    ...IMAGE_CATEGORIES
  ];

  const AUDIO_CATEGORIES = [
    { id: "voice", name: "Voice Type & Gender", icon: "mic", items: [
        { name: "Warm Baritone Male", tag: "#VOICE_BARITONE", desc: "Rich narrative resonance", thumb: "https://upload.wikimedia.org/wikipedia/commons/6/6f/Neumann_U87_Ai.png" },
        { name: "Clear Soprano Female", tag: "#VOICE_SOPRANO", desc: "Crisp vocal clarity", thumb: "https://upload.wikimedia.org/wikipedia/commons/6/6f/Neumann_U87_Ai.png" },
        { name: "Cinematic Trailer Voice", tag: "#VOICE_EPIC_TRAILER", desc: "Deep booming presence", thumb: "https://upload.wikimedia.org/wikipedia/commons/2/22/Shure_SM7B.png" },
        { name: "Soft Spoken Gentle", tag: "#VOICE_GENTLE", desc: "Intimate ASMR tone", thumb: "https://upload.wikimedia.org/wikipedia/commons/2/22/Shure_SM7B.png" }
      ]
    },
    { id: "accent", name: "Accent & Dialect", icon: "globe", items: [
        { name: "British Received Pronunciation", tag: "#ACCENT_BRITISH", desc: "Refined London cadence" },
        { name: "American Cinematic", tag: "#ACCENT_AMERICAN", desc: "Standard neutral broadcast" },
        { name: "French European", tag: "#ACCENT_FRENCH", desc: "Articulate European warmth" },
        { name: "Australian Accent", tag: "#ACCENT_AUSTRALIAN", desc: "Natural relaxed delivery" }
      ]
    },
    { id: "mood", name: "Audio Mood & Emotion", icon: "spark", items: [
        { name: "Suspenseful Thriller", tag: "#MOOD_SUSPENSE", desc: "Tense heartbeat rhythm" },
        { name: "Uplifting Cinematic", tag: "#MOOD_UPLIFTING", desc: "Inspiring orchestral swell" },
        { name: "Melancholic Piano", tag: "#MOOD_MELANCHOLY", desc: "Emotional reflective keys" },
        { name: "Cyberpunk Synthwave", tag: "#MOOD_SYNTHWAVE", desc: "Futuristic pulsing bass" }
      ]
    },
    { id: "mic", name: "Microphone & Studio", icon: "sliders", items: [
        { name: "Neumann U87 Studio Condenser", tag: "#MIC_NEUMANN_U87", desc: "Broadcast pristine vocals", thumb: "https://upload.wikimedia.org/wikipedia/commons/6/6f/Neumann_U87_Ai.png" },
        { name: "Shure SM7B Dynamic", tag: "#MIC_SHURE_SM7B", desc: "Warm rich radio voice", thumb: "https://upload.wikimedia.org/wikipedia/commons/2/22/Shure_SM7B.png" },
        { name: "Vintage Ribbon Mic", tag: "#MIC_RIBBON", desc: "Classic 1950s warmth", thumb: "https://upload.wikimedia.org/wikipedia/commons/6/6f/Neumann_U87_Ai.png" }
      ]
    },
    { id: "effects", name: "Audio Effects & Processing", icon: "check", items: [
        { name: "Cinematic Reverb & Echo", tag: "#FX_CINEMATIC_REVERB", desc: "Massive concert hall space" },
        { name: "Studio Compression & EQ", tag: "#FX_STUDIO_COMPRESSION", desc: "Radio-ready punchy dynamics" },
        { name: "Radio Telephone Filter", tag: "#FX_RADIO_FILTER", desc: "Lo-fi vintage broadcast" }
      ]
    }
  ];

  function getCategoriesForApp(currentApp) {
    if (currentApp.section === 'audio') return AUDIO_CATEGORIES;
    if (currentApp.section === 'video') return VIDEO_CATEGORIES;
    return IMAGE_CATEGORIES;
  }

  function openGlobalCinematicModal(anchor, onInsert, initialCatId = null) {
    const categories = getCategoriesForApp(app);
    let activeCatId = initialCatId && categories.some(c => c.id === initialCatId) ? initialCatId : categories[0].id;
    let searchQuery = "";

    const content = el("div", { style: { display: "grid", gap: "12px", width: "560px", maxWidth: "92vw", maxHeight: "80vh" } });

    const renderModalContent = () => {
      const cat = categories.find((c) => c.id === activeCatId) || categories[0];
      const items = cat.items.filter((i) => !searchQuery || i.name.toLowerCase().includes(searchQuery.toLowerCase()) || i.tag.toLowerCase().includes(searchQuery.toLowerCase()));

      const searchInput = el("input", {
        type: "text",
        placeholder: `Search ${cat.name}...`,
        value: searchQuery,
        style: { width: "100%", height: "40px", padding: "0 12px", borderRadius: "8px", background: "#16161a", border: "1px solid #2a2a30", color: "#fff", font: "inherit", outline: "none", boxSizing: "border-box" },
        oninput: (e) => { searchQuery = e.target.value; renderModalContent(); }
      });

      const catTabs = el("div", { style: { display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "4px" } },
        ...categories.map((c) => el("button", {
          type: "button",
          class: `btn small ${c.id === activeCatId ? "lime" : "ghost"}`,
          style: { whiteSpace: "nowrap", borderRadius: "6px" },
          onclick: () => { activeCatId = c.id; searchQuery = ""; renderModalContent(); }
        }, c.name))
      );

      const grid = el("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "10px", maxHeight: "50vh", overflowY: "auto", padding: "2px" } },
        ...items.map((item) => {
          const isVideo = Boolean(item.url);
          const hasThumb = Boolean(item.thumb);
          const card = el("button", {
            type: "button",
            style: {
              background: "#18181d", border: "1px solid #2d2d35", borderRadius: "10px", padding: "8px",
              display: "grid", gridTemplateRows: (isVideo || hasThumb) ? "76px auto" : "auto", gap: "6px", textAlign: "left", cursor: "pointer",
              transition: "border-color 0.15s ease", position: "relative", overflow: "hidden"
            },
            onclick: () => {
              onInsert(item.tag);
              closePopover();
              toast(`Added ${item.tag}`);
            }
          });

          if (isVideo) {
            const vid = el("video", { src: `${item.url}#t=0.1`, muted: true, loop: true, playsinline: true, style: { width: "100%", height: "100%", objectFit: "cover", borderRadius: "6px" } });
            card.onmouseenter = () => { vid.currentTime = 0; vid.play().catch(() => {}); };
            card.onmouseleave = () => { vid.pause(); vid.currentTime = 0.1; };
            card.append(vid);
          } else if (hasThumb) {
            const img = el("img", {
              src: item.thumb,
              alt: item.name,
              style: { width: "100%", height: "100%", objectFit: "cover", borderRadius: "6px" },
              onerror: () => {
                img.replaceWith(el("div", { style: { width: "100%", height: "100%", display: "grid", placeItems: "center", background: "#22222a", borderRadius: "6px", color: "var(--accent)" } }, icon(cat.icon || "spark")));
              }
            });
            card.append(img);
          }

          const lbl = el("div", { style: { display: "grid", gap: "2px" } },
            el("span", { style: { fontSize: "12px", fontWeight: "600", color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, item.name),
            el("span", { style: { fontSize: "10px", color: "var(--dim)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, item.desc || item.tag)
          );
          card.append(lbl);
          return card;
        })
      );

      content.replaceChildren(
        el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
          el("h3", { style: { margin: 0, fontSize: "16px", color: "#fff" } }, `${app.section === 'audio' ? 'Audio' : 'Cinematic'} Creative Controls: ${cat.name}`),
          el("small", { class: "dim" }, "Click preset to insert hashtag")
        ),
        searchInput,
        catTabs,
        grid
      );
    };

    renderModalContent();
    popover(anchor, content, { wide: true });
  }

  // Hashtag Autocomplete Popup for prompt textareas
  function attachHashtagAutocomplete(textarea, inpId = null) {
    let popupNode = null;

    const closeHashtagPopup = () => {
      if (popupNode) {
        popupNode.remove();
        popupNode = null;
      }
    };

    textarea.addEventListener("input", () => {
      const val = textarea.value;
      const cursorPos = textarea.selectionStart ?? val.length;
      const textBefore = val.slice(0, cursorPos);
      const matchHash = /(?:^|\s)#([a-zA-Z0-9_]*)$/.exec(textBefore);
      const matchAt = /(?:^|\s)@([a-zA-Z0-9_\s]*)$/.exec(textBefore);

      if (matchHash || matchAt) {
        const isAt = Boolean(matchAt);
        const query = (isAt ? matchAt[1] : matchHash[1]).toLowerCase();
        const itemsList = isAt ? reusable.list("all") : getCategoriesForApp(app).flatMap((c) => c.items);
        const filtered = itemsList.filter((i) => (i.name || '').toLowerCase().includes(query) || (isAt ? false : (i.tag || '').toLowerCase().includes(query))).slice(0, 8);

        if (filtered.length > 0 && textarea.parentNode) {
          if (!popupNode) {
            popupNode = el("div", {
              class: "hashtag-popup",
              style: {
                position: "absolute",
                bottom: "100%",
                left: "0",
                background: "#18181d",
                border: "1px solid #33333d",
                borderRadius: "10px",
                padding: "6px",
                zIndex: "999",
                width: "290px",
                maxHeight: "260px",
                overflowY: "auto",
                boxShadow: "0 10px 30px rgba(0,0,0,0.6)",
                display: "grid",
                gap: "4px"
              }
            });
            textarea.parentNode.style.position = "relative";
            textarea.parentNode.append(popupNode);
          }
          popupNode.replaceChildren(...filtered.map((item) => el("button", {
            type: "button",
            style: { background: "none", border: 0, padding: "8px 10px", textAlign: "left", borderRadius: "6px", color: "#fff", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", gap: "8px" },
            onmousedown: (e) => {
              e.preventDefault();
              const symbolIdx = textBefore.lastIndexOf(isAt ? "@" : "#");
              const insertion = isAt ? `@${item.name} ` : item.tag + " ";
              const newText = val.slice(0, symbolIdx) + insertion + val.slice(cursorPos);
              textarea.value = newText;
              const nextCursor = symbolIdx + insertion.length;
              textarea.selectionStart = textarea.selectionEnd = nextCursor;
              const targetId = inpId || promptInput(app)?.id;
              if (targetId) values[targetId] = textarea.value;
              closeHashtagPopup();
              textarea.focus();
            }
          },
            el("span", { style: { fontSize: "12.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, item.name),
            el("span", { style: { fontSize: "11px", color: isAt ? "var(--lime)" : "var(--accent)", fontFamily: "monospace", flexShrink: 0 } }, isAt ? `@${item.category}` : item.tag)
          )));
          return;
        }
      }
      closeHashtagPopup();
    });

    textarea.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && popupNode) {
        closeHashtagPopup();
      }
    });

    textarea.addEventListener("blur", () => {
      setTimeout(closeHashtagPopup, 200);
    });
  }

  // ------------------------------------------------------------------ Composer layout (prompt-first image & audio)
  function buildComposer() {
    const pInp = promptInput(app);
    const fileInputs = app.inputs.filter(isFile);
    const cameraInp = app.inputs.find((i) => i.id === "camera" || i.id === "moves");
    const primarySelects = app.inputs.filter((i) => !isFile(i) && i !== pInp && (i.type === "select" || i.gallery) && i.id !== "camera" && i.id !== "moves");
    if (cameraInp) {
      primarySelects.unshift(cameraInp);
    } else if (app.section === 'video' || app.section === 'image') {
      const dummyCameraInp = { id: "camera", type: "select", label: "Camera Move", default: "Static", options: [{value:"Static", label:"Static"}] };
      primarySelects.unshift(dummyCameraInp);
    }
    const advInputs = app.inputs.filter((i) => !isFile(i) && i !== pInp && !primarySelects.includes(i));
    const ex = exampleItem(app);

    const ta = pInp ? el("textarea", {
      class: "cmp-prompt",
      placeholder: pInp.required ? t("ws.prompt.ph") : t("ws.prompt.opt", { label: pInp.label }),
      value: values[pInp.id] ?? "",
      oninput: () => { values[pInp.id] = ta.value; },
      onkeydown: (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); submitRun(); } },
    }) : null;
    if (pInp) {
      fieldUpdaters.set(pInp.id, () => { ta.value = String(values[pInp.id] ?? ""); });
      attachHashtagAutocomplete(ta, pInp.id);
    }

    // Prominent Context-Aware Creative Control Bar immediately around prompt area
    const isAudioApp = app.section === 'audio';
    const isVideoApp = app.section === 'video';

    const mainBtnText = isAudioApp ? "🎙️ Audio Studio Controls" : isVideoApp ? "🎬 Cinematic Video Controls" : "🖼️ Image & Camera Controls";
    const btn1Text = isAudioApp ? "🎙️ Voice Type" : isVideoApp ? "🎥 Camera Move" : "📷 Camera Body";
    const btn1Cat = isAudioApp ? "voice" : isVideoApp ? "movement" : "camera";
    const btn2Text = isAudioApp ? "🌍 Accent" : isVideoApp ? "📷 Camera & Lens" : "🔍 Lens & DOF";
    const btn2Cat = isAudioApp ? "accent" : isVideoApp ? "camera" : "lens";
    const btn3Text = isAudioApp ? "✨ Audio Mood" : isVideoApp ? "💡 Lighting & LUT" : "💡 Lighting & LUT";
    const btn3Cat = isAudioApp ? "mood" : isVideoApp ? "lighting" : "lighting";

    const cinematicToolbar = el("div", { class: "cinematic-toolbar", style: { display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--line-2)", marginBottom: "8px" } },
      el("button", {
        type: "button",
        class: "btn small lime",
        style: { display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: "700" },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          if (ta) {
            ta.value = (ta.value ? ta.value + " " : "") + tag + " ";
            values[pInp.id] = ta.value;
            ta.focus();
          }
        })
      }, icon("spark"), mainBtnText),
      el("button", {
        type: "button",
        class: "btn small ghost",
        style: { fontSize: "11.5px" },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          if (ta) { ta.value = (ta.value ? ta.value + " " : "") + tag + " "; values[pInp.id] = ta.value; ta.focus(); }
        }, btn1Cat)
      }, btn1Text),
      el("button", {
        type: "button",
        class: "btn small ghost",
        style: { fontSize: "11.5px" },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          if (ta) { ta.value = (ta.value ? ta.value + " " : "") + tag + " "; values[pInp.id] = ta.value; ta.focus(); }
        }, btn2Cat)
      }, btn2Text),
      el("button", {
        type: "button",
        class: "btn small ghost",
        style: { fontSize: "11.5px" },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          if (ta) { ta.value = (ta.value ? ta.value + " " : "") + tag + " "; values[pInp.id] = ta.value; ta.focus(); }
        }, btn3Cat)
      }, btn3Text),
      el("button", {
        type: "button",
        class: "btn small ghost",
        style: { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11.5px" },
        onclick: (e) => openReusablePicker("all", (item) => {
          if (ta) {
            const mention = `@${item.name} `;
            ta.value = (ta.value ? ta.value + " " : "") + mention;
            values[pInp.id] = ta.value;
            ta.focus();
          }
        })
      }, "+ Reusable")
    );

    const attachRow = fileInputs.length ? el("div", { class: "cmp-attach" }) : null;
    if (attachRow) {
      const drawAttach = () => {
        attachRow.replaceChildren(...fileInputs.map((inp) => {
          const f = files[inp.id];
          const url = previews.get(inp.id);
          const fileIn = el("input", {
            type: "file", hidden: true,
            accept: inp.type === "video" ? "video/*" : inp.type === "audio" ? "audio/*" : "image/*",
            onchange: () => { if (fileIn.files?.[0]) setFile(inp.id, fileIn.files[0]); fileIn.value = ""; },
          });
          if (f && url) {
            return el("div", { class: "att" },
              inp.type === "video" ? el("video", { src: url, muted: true }) : el("img", { src: url, alt: f.name }),
              el("span", { class: "lbl" }, inp.label),
              el("button", { class: "x", type: "button", title: t("ws.remove"), onclick: () => setFile(inp.id, null) }, "×"));
          }
          return el("button", {
            class: "att need", type: "button", title: t("ws.add", { what: inp.label }),
            onclick: () => fileIn.click(),
          }, "+", el("span", { class: "lbl" }, inp.label), fileIn);
        }));
      };
      for (const inp of fileInputs) fieldUpdaters.set(inp.id, drawAttach);
      drawAttach();
    }

    const fam = familyOf(app);
    const modelBtn = el("button", {
      class: "chip model", type: "button",
      onclick: () => fam.length > 1 && openFamilyPicker(modelBtn),
    },
    el("span", { class: "thumb" }, ex ? thumb(ex, { play: "none" }) : icon(iconOf(app))),
    el("span", { class: "v" }, app.name),
    fam.length > 1 ? icon("chev") : null);

    const chips = [modelBtn, modesSwitch()];

    if (app.presets?.length) {
      const pVal = el("span", { class: "v" });
      const pBtn = el("button", {
        class: "chip", type: "button",
        onclick: () => popover(pBtn, el("div", {},
          el("h4", {}, t("ws.preset")),
          el("button", { class: "opt", type: "button", "aria-selected": String(!presetId), onclick: () => { presetId = null; closePopover(); syncPreset(); } }, t("ws.preset.none"), el("span", { class: "chk" }, icon("check"))),
          ...app.presets.map((p) => el("button", {
            class: "opt", type: "button", "aria-selected": String(presetId === p.id),
            onclick: () => { presetId = p.id; closePopover(); syncPreset(); },
          }, p.label, el("span", { class: "chk" }, icon("check")))))),
      }, el("span", { class: "k" }, t("ws.preset")), pVal, icon("chev"));
      const syncPreset = () => {
        const cur = app.presets.find((p) => p.id === presetId);
        pVal.textContent = cur ? cur.label : t("ws.preset.none");
        pBtn.classList.toggle("on", Boolean(cur));
      };
      syncPreset();
      fieldUpdaters.set("__preset", syncPreset);
      chips.push(pBtn);
    }

    for (const inp of primarySelects.slice(0, 4)) {
      const vSpan = el("span", { class: "v" });
      const cBtn = el("button", {
        class: "chip", type: "button",
        onclick: () => openSelectPopover(cBtn, inp, syncChip),
      }, el("span", { class: "k" }, inp.label), vSpan, icon("chev"));
      const syncChip = () => {
        vSpan.textContent = selectDisplay(inp);
        cBtn.classList.toggle("filled", Boolean(values[inp.id] && (!Array.isArray(values[inp.id]) || values[inp.id].length)));
      };
      syncChip();
      fieldUpdaters.set(inp.id, syncChip);
      chips.push(cBtn);
    }

    if (app.available_models?.length > 0) {
      const mVal = el("span", { class: "v" });
      const mBtn = el("button", {
        class: "chip", type: "button",
        onclick: () => popover(mBtn, el("div", {},
          el("h4", {}, t("how.primary_model")),
          ...app.available_models.map((m) => el("button", {
            class: "opt", type: "button", "aria-selected": String(selectedModelId === m.id),
            onclick: () => { selectedModelId = m.id; closePopover(); syncModel(); },
          }, m.name, el("span", { class: "chk" }, icon("check")))))),
      }, el("span", { class: "k" }, t("ws.model")), mVal, icon("chev"));
      const syncModel = () => {
        const cur = app.available_models.find((m) => m.id === selectedModelId) || app.available_models[0];
        mVal.textContent = cur ? cur.name : "Default";
      };
      syncModel();
      chips.push(mBtn);
    }

    const extraAdv = [...primarySelects.slice(4), ...advInputs];
    if (extraAdv.length) {
      const advBtn = el("button", {
        class: "chip square", type: "button", title: t("ws.advanced"), "aria-label": t("ws.advanced"),
        onclick: () => popover(advBtn, el("div", { class: "pad", style: { width: "320px" } },
          el("h4", { style: { margin: 0 } }, t("ws.advanced")),
          ...extraAdv.map((i) => renderFieldControl(i, { compact: true })))),
      }, icon("sliders"));
      chips.push(advBtn);
    }

    const runStatus = canRun();
    const genBtn = generateButton();
    const hint = el("div", { class: "cmp-hint err", hidden: !runStatus.reason }, runStatus.reason);
    syncRunUi = () => {
      const next = canRun();
      genBtn._syncRun(next.ok);
      hint.hidden = !next.reason;
      hint.replaceChildren(...(next.reason ? [next.reason] : []));
    };

    const composer = el("div", { class: "composer" },
      cinematicToolbar,
      el("div", { class: "cmp-top" }, attachRow, ta),
      el("div", { class: "cmp-row" }, ...chips.filter(Boolean), el("span", { class: "grow" }), countControl(), genBtn),
      hint);

    composer.addEventListener("dragover", (e) => { e.preventDefault(); composer.classList.add("drag"); });
    composer.addEventListener("dragleave", () => composer.classList.remove("drag"));
    composer.addEventListener("drop", (e) => {
      e.preventDefault();
      composer.classList.remove("drag");
      const f = e.dataTransfer.files?.[0];
      if (f && fileInputs[0]) setFile(fileInputs[0].id, f);
    });

    return composer;
  }

  // ------------------------------------------------------------------ Sidebar layout (video & tools)
  function buildSidebar() {
    const ex = exampleItem(app);
    const fam = familyOf(app);
    const vTab = videoTabOf(app.id);

    const sideTabs = vTab ? el("div", { class: "side-tabs" }, ...VIDEO_TABS.map((tab) =>
      el("button", {
        type: "button", "aria-selected": String(tab.id === vTab),
        onclick: () => { if (tab.apps[0]) location.hash = `#/app/${tab.apps[0]}`; },
      }, t(`vtab.${tab.id}`)))) : null;

    const modelCard = el("div", {
      class: "model-card", tabindex: "0", role: "button",
      onclick: () => fam.length > 1 && openFamilyPicker(modelCard),
      onkeydown: (e) => { if (e.key === "Enter" && fam.length > 1) openFamilyPicker(modelCard); },
    },
    ex ? thumb(ex, { play: "hover" }) : el("div", { class: "media" }),
    fam.length > 1 ? el("span", { class: "change" }, t("ws.change"), icon("chev")) : null,
    el("div", { class: "txt" },
      el("h3", { class: "display" }, app.name),
      el("p", {}, tagline(app))));
    hoverPlay(modelCard, modelCard.querySelector("video"));

    const primary = [];
    const advanced = [];
    for (const inp of app.inputs) {
      if (isFile(inp) || inp.required || inp.type === "textarea" || inp.gallery) primary.push(inp);
      else advanced.push(inp);
    }

    const presetField = app.presets?.length ? (() => {
      const seg = el("div", { class: "seg" });
      const sync = () => {
        seg.replaceChildren(
          el("button", { type: "button", "aria-pressed": String(!presetId), onclick: () => { presetId = null; sync(); } }, t("ws.preset.none")),
          ...app.presets.map((p) => el("button", {
            type: "button", "aria-pressed": String(presetId === p.id),
            onclick: () => applyPreset(p),
          }, p.label)));
      };
      sync();
      fieldUpdaters.set("__preset", sync);
      return el("div", { class: "field" }, el("div", { class: "lbl" }, t("ws.preset")), seg);
    })() : null;

    const modelPickerField = app.available_models?.length > 0 ? (() => {
      const sel = el("select", {
        style: {
          width: "100%", height: "38px", padding: "0 10px", borderRadius: "10px",
          background: "#0f0f11", border: "1px solid #2a2a2f", color: "var(--ink)", font: "inherit",
        },
        onchange: () => { selectedModelId = sel.value; },
      }, ...app.available_models.map((m) => el("option", { value: m.id, selected: m.id === selectedModelId }, m.name)));
      return el("div", { class: "field" }, el("div", { class: "lbl" }, t("ws.model")), sel);
    })() : null;

    const advDetails = advanced.length ? el("details", { class: "adv" },
      el("summary", {}, t("ws.advanced"), icon("chev")),
      el("div", { class: "in" }, ...advanced.map((i) => renderFieldControl(i)))) : null;

    const runStatus = canRun();
    const genBtn = generateButton({ wide: true });
    const noteEl = el("p", { class: "side-note err", hidden: !runStatus.reason }, runStatus.reason);
    syncRunUi = () => {
      const next = canRun();
      genBtn._syncRun(next.ok);
      noteEl.hidden = !next.reason;
      noteEl.replaceChildren(...(next.reason ? [next.reason] : []));
    };

    const isAudioApp = app.section === 'audio';
    const isVideoApp = app.section === 'video';
    const sideMainText = isAudioApp ? "🎙️ Audio Controls" : isVideoApp ? "🎬 Video Controls" : "🖼️ Image Controls";
    const sideBtn1Text = isAudioApp ? "🎙️ Voice" : isVideoApp ? "🎥 Move" : "📷 Body";
    const sideBtn1Cat = isAudioApp ? "voice" : isVideoApp ? "movement" : "camera";
    const sideBtn2Text = isAudioApp ? "🌍 Accent" : isVideoApp ? "📷 Lens" : "🔍 Lens";
    const sideBtn2Cat = isAudioApp ? "accent" : isVideoApp ? "camera" : "lens";
    const sideBtn3Text = isAudioApp ? "✨ Mood" : isVideoApp ? "💡 Light" : "💡 Light";
    const sideBtn3Cat = isAudioApp ? "mood" : isVideoApp ? "lighting" : "lighting";

    const cinematicSidebarToolbar = el("div", { class: "cinematic-toolbar", style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--line-2)", marginBottom: "10px" } },
      el("button", {
        type: "button",
        class: "btn small lime",
        style: { display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: "700", width: "100%", justifyContent: "center" },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          const ta = document.querySelector("textarea");
          if (ta) {
            ta.value = (ta.value ? ta.value + " " : "") + tag + " ";
            ta.dispatchEvent(new Event('input'));
            ta.focus();
          }
        })
      }, icon("spark"), sideMainText),
      el("button", {
        type: "button",
        class: "btn small ghost",
        style: { fontSize: "11px", flex: 1 },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          const ta = document.querySelector("textarea");
          if (ta) { ta.value = (ta.value ? ta.value + " " : "") + tag + " "; ta.dispatchEvent(new Event('input')); ta.focus(); }
        }, sideBtn1Cat)
      }, sideBtn1Text),
      el("button", {
        type: "button",
        class: "btn small ghost",
        style: { fontSize: "11px", flex: 1 },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          const ta = document.querySelector("textarea");
          if (ta) { ta.value = (ta.value ? ta.value + " " : "") + tag + " "; ta.dispatchEvent(new Event('input')); ta.focus(); }
        }, sideBtn2Cat)
      }, sideBtn2Text),
      el("button", {
        type: "button",
        class: "btn small ghost",
        style: { fontSize: "11px", flex: 1 },
        onclick: (e) => openGlobalCinematicModal(e.currentTarget, (tag) => {
          const ta = document.querySelector("textarea");
          if (ta) { ta.value = (ta.value ? ta.value + " " : "") + tag + " "; ta.dispatchEvent(new Event('input')); ta.focus(); }
        }, sideBtn3Cat)
      }, sideBtn3Text)
    );

    return el("aside", { class: "side" },
      sideTabs,
      el("div", { class: "side-scroll" },
        modelCard,
        modesSwitch(),
        modelPickerField,
        cinematicSidebarToolbar,
        ...primary.map((i) => renderFieldControl(i)),
        presetField,
        advDetails),
      el("div", { class: "side-foot" },
        el("div", { class: "row" }, countControl(), genBtn),
        noteEl));
  }

  // ------------------------------------------------------------------ Main area (History / Lab Example / How it works)
  let stopFeed = null;

  function emptyHistoryState() {
    const ex = exampleItem(app);
    if (layout === "composer") {
      return el("div", { class: "feed-empty" },
        el("div", {},
          el("div", { class: "glass" }, icon(iconOf(app))),
          el("h2", { class: "display" }, t("ws.create.title"), el("span", {}, app.name)),
          el("p", {}, app.summary || tagline(app)),
          ex ? el("button", { class: "ex", type: "button", onclick: () => applyExample(ex) },
            thumb(ex, { play: "none" }),
            el("div", {}, el("b", {}, t("ws.example")), el("small", {}, t("ws.useex")))) : null));
    }

    return el("div", { class: "ws-hero" },
      el("div", {},
        el("h1", { class: "display" }, app.name),
        el("p", {}, app.summary || tagline(app)),
        el("div", { class: "row" },
          ex ? el("button", { class: "btn lime", type: "button", onclick: () => applyExample(ex) }, icon("spark"), t("ws.useex")) : null,
          el("button", { class: "btn ghost", type: "button", onclick: () => { activeTab = "how"; drawMain(); } }, t("ws.how")))),
      ex ? el("div", { class: "flow" },
        ex.inputs?.length ? el("div", { class: "ins" }, ...ex.inputs.slice(0, 2).map((inp) =>
          el("div", { class: "media" }, inp.play
            ? el("video", { src: `${inp.play}#t=0.1`, muted: true, preload: "metadata" })
            : el("img", { src: inp.thumb || inp.file, alt: inp.label })))) : null,
        ex.inputs?.length ? el("span", { class: "arrow" }, icon("arrow")) : null,
        el("div", { class: "out" }, thumb(ex, { play: "visible" }))) : null);
  }

  async function applyExample(ex) {
    if (!ex) return;
    Object.assign(values, ex.values || {});
    if (ex.seed != null && app.inputs.some((i) => i.id === "seed")) values.seed = ex.seed;
    for (const fn of fieldUpdaters.values()) fn();
    if (ex.inputs?.length) {
      await Promise.all(ex.inputs.map(async (inp) => {
        if (!inp.file) return;
        try {
          const f = await fetchAsFile(inp.file, inp.id);
          setFile(inp.id, f);
        } catch { /* ignore */ }
      }));
    }
    toast(t("toast.loaded", { app: app.name }));
  }

  function renderLabTab() {
    const ex = exampleItem(app);
    if (!ex) return el("div", { class: "empty" }, t("explore.noex"));
    const labelMap = Object.fromEntries(app.inputs.map((i) => [i.id, i.label]));
    const vals = Object.entries(ex.values || {});
    return el("div", { class: "ex-big" },
      el("div", { class: "stage" },
        ex.type === "video"
          ? el("video", { src: ex.full, poster: ex.poster, controls: true, loop: true, playsinline: true })
          : ex.type === "audio"
            ? el("div", { class: "audio-box" }, el("audio", { src: ex.full, controls: true }))
            : el("img", { src: ex.full, alt: app.name })),
      el("div", { class: "side2" },
        el("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
          el("button", { class: "btn lime", type: "button", onclick: () => applyExample(ex) }, icon("spark"), t("ws.useex")),
          flagButton(flags.key(app.id))),
        ex.inputs?.length ? el("div", { class: "ins-row" }, ...ex.inputs.map((inp) =>
          el("figure", {},
            el("div", { class: "media" }, inp.play
              ? el("video", { src: `${inp.play}#t=0.1`, muted: true, preload: "metadata" })
              : el("img", { src: inp.thumb || inp.file, alt: inp.label })),
            el("figcaption", {}, inp.label)))) : null,
        vals.length ? el("dl", { class: "vals" }, ...vals.flatMap(([k, v]) => [
          el("dt", {}, labelMap[k] || k),
          el("dd", {}, Array.isArray(v) ? v.join(", ") : String(v)),
        ])) : null));
  }

  function renderHowTab() {
    const a = app.availability || {};
    const filteredCredits = (app.credits || []).filter((c) => !/comfy|higgsfield|kijai/i.test(String(c)));
    const statusLabel = !a.supported
      ? t("tag.unsupported")
      : a.available
        ? t("status.ready")
        : t("tag.unavailable");

    return el("div", { class: "how-grid" },
      el("div", { class: "card" },
        el("h3", {}, icon("layers"), t("how.pipeline")),
        el("p", {}, t("how.pipeline.d", { name: app.name })),
        el("dl", { class: "vals" },
          el("dt", {}, t("how.capability")), el("dd", {}, a.capability || app.section),
          el("dt", {}, t("how.primary_model")), el("dd", {}, a.modelName || app.name),
          el("dt", {}, t("how.status")), el("dd", {}, statusLabel)),
        a.reason ? el("p", {}, a.reason) : null),

      el("div", { class: "card" },
        el("h3", {}, icon("chip"), t("how.models")),
        app.available_models?.length
          ? el("table", { class: "models" }, ...app.available_models.map((m) => el("tr", {},
            el("td", {}, el("div", {}, m.name)),
            el("td", { class: "r" }, m.category || app.section))))
          : app.models?.length
            ? el("table", { class: "models" }, ...app.models.map((m) => el("tr", {},
              el("td", {},
                el("div", {}, m.name),
                m.license || m.optional
                  ? el("small", { class: "dim" }, [m.license, m.optional ? t("how.optional") : null].filter(Boolean).join(" · "))
                  : null),
              el("td", { class: "r" }, m.phase || ""))))
            : el("p", {}, t("fit.none"))),

      el("div", { class: "card" },
        el("h3", {}, icon("sliders"), t("how.settings")),
        el("dl", { class: "vals" },
          el("dt", {}, t("how.inputs")), el("dd", {}, String(app.inputs.length)),
          el("dt", {}, t("ws.preset")), el("dd", {}, String(app.presets?.length ?? 0))),
        filteredCredits.length ? el("div", {},
          el("h3", { style: { marginTop: "6px" } }, t("how.credits")),
          ...filteredCredits.map((c) => el("p", {}, c))) : null,
        app.notes ? el("p", {}, el("b", {}, `${t("how.notes")}: `), app.notes) : null));
  }

  function drawMain() {
    stopFeed?.();
    stopFeed = null;

    const tabs = el("div", { class: "tabs" }, ...[
      ["history", t("ws.history")],
      ["lab", t("ws.library")],
      ["how", t("ws.how")],
    ].map(([id, label]) => el("button", {
      type: "button", "aria-selected": String(activeTab === id),
      onclick: () => { activeTab = id; drawMain(); },
    }, label)));

    const right = activeTab === "history" ? el("div", { class: "right" },
      el("label", { style: { display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12.5px", color: "var(--dim)", cursor: "pointer" } },
        t("ws.dense"),
        el("span", { class: "switch" },
          el("input", { type: "checkbox", checked: dense, onchange: (e) => { dense = e.target.checked; drawMain(); } }),
          el("i")))) : null;

    const top = el("div", { class: "ws-top" }, tabs, right);
    const content = el("div", { style: { flex: 1, display: "flex", flexDirection: "column" } });

    if (activeTab === "history") {
      stopFeed = feedView(content, { app: app.id, empty: () => emptyHistoryState(), dense });
    } else if (activeTab === "lab") {
      content.replaceChildren(renderLabTab());
    } else {
      content.replaceChildren(renderHowTab());
    }

    mainBody.replaceChildren(top, content);
  }

  drawMain();
  cleanups.push(() => stopFeed?.());

  // Hydrate any pending files (recreate / useIn / example)
  if (loadJob?.inputs?.length) {
    Promise.all(loadJob.inputs.map(async (inp) => {
      if (!inp.file) return;
      try {
        const f = await fetchAsFile(inp.file, inp.name || inp.id);
        setFile(inp.id, f);
      } catch { /* ignore */ }
    })).then(() => {
      if (loadJob.run) submitRun();
    });
  } else if (loadJob?.run) {
    queueMicrotask(() => submitRun());
  }

  // Paste image support on the workspace
  const onPaste = (e) => {
    const fileItem = [...(e.clipboardData?.items || [])].find((it) => it.kind === "file" && it.type.startsWith("image/"));
    if (!fileItem) return;
    const targetInput = app.inputs.find((i) => i.type === "image" && !i.paint);
    if (!targetInput) return;
    const f = fileItem.getAsFile();
    if (f) setFile(targetInput.id, f);
  };
  document.addEventListener("paste", onPaste);
  cleanups.push(() => document.removeEventListener("paste", onPaste));

  const root = layout === "composer"
    ? el("div", { class: "ws l-composer" },
      el("div", { class: "ws-main" }, mainBody),
      buildComposer())
    : el("div", { class: "ws l-sidebar" },
      buildSidebar(),
      el("div", { class: "ws-main" }, mainBody));

  return {
    node: root,
    app,
    dispose: () => cleanups.forEach((fn) => fn()),
  };
}
