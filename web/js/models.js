// Per-app studio availability notices purely from client-side catalog metadata.
import { el } from "./util.js";
import { t } from "./i18n.js";

/** Badge shown on catalog cards when an app is unavailable. */
export function needTag(app) {
  const a = app.availability;
  if (!a) return null;
  if (!a.supported) {
    return el("span", { class: "tag dark need-unsupported", title: a.reason || t("ws.unsupported") }, t("tag.unsupported"));
  }
  if (!a.available) {
    return el("span", { class: "tag dark need-unsupported", title: a.reason || t("ws.unsupported") }, t("tag.unavailable"));
  }
  return null;
}

export function needText(app) {
  const a = app.availability;
  if (!a) return "";
  if (!a.supported) return a.reason || t("ws.unsupported");
  if (!a.available) return a.reason || t("ws.unsupported");
  return "";
}

/** Inline notice inside the workspace when an app cannot run. */
export function needNode(app) {
  const a = app.availability;
  if (!a) return null;
  if (!a.supported) {
    return el("span", {}, a.reason || t("ws.unsupported"));
  }
  if (!a.available) {
    return el("span", {}, a.reason || t("ws.unsupported"));
  }
  return null;
}
