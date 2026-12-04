// Top navigation bar: studios, featured apps, language switcher, profile/auth, and create CTA.
import { el, icon, logoMark, popover, closePopover } from "./util.js";
import { t, lang, LANGS, setLang } from "./i18n.js";
import { byId, FEATURED } from "./catalog.js";
import { attachMenus } from "./menu.js";

/** Build the bar once; update() marks the current page. */
export function topbar({ onLang }) {
  let user = null;
  let isAdmin = false;

  function loadUserState() {
    user = null;
    isAdmin = false;
    try {
      const userStr = localStorage.getItem('spacix_user');
      if (userStr) {
        user = JSON.parse(userStr);
        if (user && (user.role === 'Super Admin' || user.role === 'Admin')) {
          isAdmin = true;
        }
      }
    } catch (e) {}
  }
  loadUserState();

  const items = [
    ["explore", "#/", "compass"],
    ["image", "#/image", "image"],
    ["video", "#/video", "video"],
    ["audio", "#/audio", "audio"],
    ["apps", "#/apps", "layers"],
    ["library", "#/library", "film"],
    ["elements", "#/elements", "box"],
  ];

  if (isAdmin) {
    items.push(["admin", "#/admin", "shield"]);
  }

  const links = new Map();
  const nav = el("nav", { class: "nav-main", "aria-label": "SPACIX" });
  for (const [key, hash] of items) {
    const a = el("a", { href: hash }, t(`nav.${key}`));
    links.set(key, a);
    nav.append(a);
  }

  nav.append(el("span", { class: "sep opt-hide" }));
  for (const f of FEATURED) {
    const app = byId.get(f.id);
    if (!app) continue;
    const a = el("a", { href: `#/app/${app.id}`, class: "opt-hide" }, app.name,
      f.tag ? el("span", { class: `tag${f.tag === "new" ? "" : " violet"}` }, t(`tag.${f.tag}`)) : null);
    links.set(app.id, a);
    nav.append(a);
  }

  const langBtn = el("button", { class: "icon-btn", type: "button", title: t("nav.lang"), "aria-label": t("nav.lang") }, icon("globe"));
  langBtn.onclick = () => popover(langBtn, el("div", {}, ...LANGS.map(([code, name]) => el("button", {
    class: "opt", type: "button", "aria-selected": String(code === lang),
    onclick: () => { closePopover(); setLang(code); onLang(); },
  }, name, el("span", { class: "chk" }, icon("check"))))), { align: "end" });

  // phones: the same links in a menu
  const menuBtn = el("button", { class: "icon-btn menu-btn", type: "button", "aria-label": t("nav.menu") }, icon("menu"));
  menuBtn.onclick = () => {
    const rows = [
      ...items.map(([key, hash, ic]) => [t(`nav.${key}`), hash, ic]),
      ...FEATURED.filter((f) => byId.has(f.id)).map((f) => [byId.get(f.id).name, `#/app/${f.id}`, "spark"]),
    ];
    popover(menuBtn, el("div", {}, ...rows.map(([label, hash, ic]) => el("a", { class: "opt", href: hash, onclick: closePopover }, icon(ic), label))));
  };

  const brandName = "SPACIX";
  const authBtn = el("a", { class: "btn ghost small", href: user ? "#/profile" : "#/auth" }, icon("user"), user ? (user.name || "Account") : "Sign In");

  window.addEventListener('auth-change', () => {
    loadUserState();
    authBtn.href = user ? "#/profile" : "#/auth";
    while (authBtn.childNodes.length > 1) {
      authBtn.removeChild(authBtn.lastChild);
    }
    authBtn.append(user ? (user.name || "Account") : "Sign In");
  });

  const bar = el("header", { class: "topbar" },
    menuBtn,
    el("a", { class: "logo", href: "#/", "aria-label": brandName },
      el("img", { src: "https://spacix.ticketplaster.com/brand/logo.png", alt: brandName, style: { height: "26px", width: "auto", objectFit: "contain" } })
    ),
    nav,
    el("div", { class: "nav-right" }, authBtn, langBtn, el("a", { class: "btn lime small cta", href: "#/image" }, icon("spark"), t("nav.create"))));

  attachMenus(bar, links);

  return {
    node: bar,
    update(active) {
      for (const [key, a] of links) {
        if (key === active) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      }
    },
    dispose() {},
  };
}
