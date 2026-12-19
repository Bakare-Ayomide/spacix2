// FLONTMIE Admin Console Mount Bridge (lazy-loads React/TSX Enterprise Admin Console)
import { el } from "./util.js";

export function adminView() {
  const host = el("div", { class: "admin-mount-root" });
  let disposeReact = null;
  let unmounted = false;

  import("./admin-app/mount.tsx")
    .then(({ mountAdminApp }) => {
      if (!unmounted) {
        disposeReact = mountAdminApp(host);
      }
    })
    .catch((err) => {
      host.replaceChildren(
        el(
          "div",
          { style: { padding: "40px", textAlign: "center", color: "#f87171" } },
          `Failed to load Admin Console: ${err?.message || err}`
        )
      );
    });

  return {
    node: host,
    active: "admin",
    dispose: () => {
      unmounted = true;
      disposeReact?.();
    },
  };
}
