// SPACIX Authentication View (Sign In, Register, Password Recovery) matching reference UI design
import { el, icon, toast, apiHeaders, getGuestId } from "./util.js";
import { t } from "./i18n.js";

export function authView() {
  const container = el("div", { class: "view auth-root", style: { display: "grid", placeItems: "center", minHeight: "calc(100vh - var(--top))", padding: "20px" } });
  const card = el("div", { class: "auth-card", style: { width: "100%", maxWidth: "440px", background: "#111114", border: "1px solid #222227", borderRadius: "22px", padding: "36px 32px", boxShadow: "0 24px 80px rgba(0,0,0,0.7)" } });
  
  const logoWrap = el("div", { class: "logo-wrap", style: { display: "flex", justifyContent: "center", marginBottom: "28px" } },
    el("img", { src: "https://flontmie.ticketplaster.com/brand/logo.png", alt: "FLONTMIE", style: { height: "34px", width: "auto", objectFit: "contain" } })
  );

  let mode = "signin"; // 'signin', 'register', 'recover'
  const formWrap = el("div", {});

  function render() {
    formWrap.replaceChildren();
    if (mode === "signin") {
      const backLink = el("button", { type: "button", style: { background: "none", border: 0, color: "#9b9ba3", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", padding: 0, marginBottom: "16px" }, onclick: () => { location.hash = "#/"; } }, icon("left"), "Back");
      const title = el("h2", { class: "display", style: { fontSize: "28px", margin: "0 0 8px", color: "#fff", letterSpacing: "-.01em" } }, "< WELCOME BACK!");
      const subtitle = el("p", { class: "dim", style: { fontSize: "13.5px", margin: "0 0 24px", lineHeight: "1.5" } }, "Dream beyond the frame. Shape what doesn't exist. Turn imagination into something the world can see.");
      
      const form = el("form", { style: { display: "grid", gap: "16px" } },
        el("div", { class: "field", style: { display: "grid", gap: "6px" } },
          el("input", { type: "email", name: "email", placeholder: "Email Address", required: true, style: { width: "100%", height: "46px", padding: "0 16px", borderRadius: "12px", background: "#18181c", border: "1px solid #2a2a30", color: "#fff", font: "inherit", outline: "none", boxSizing: "border-box" } })
        ),
        el("div", { class: "field", style: { display: "grid", gap: "6px", position: "relative" } },
          el("input", { type: "password", name: "password", placeholder: "Password", required: true, style: { width: "100%", height: "46px", padding: "0 44px 0 16px", borderRadius: "12px", background: "#18181c", border: "1px solid #2a2a30", color: "#fff", font: "inherit", outline: "none", boxSizing: "border-box" } }),
          el("button", { type: "button", style: { position: "absolute", right: "14px", top: "13px", background: "none", border: 0, color: "#9b9ba3", cursor: "pointer" }, onclick: (e) => {
            const inp = e.currentTarget.previousElementSibling;
            inp.type = inp.type === "password" ? "text" : "password";
          } }, icon("eye"))
        ),
        el("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: "-4px" } },
          el("button", { type: "button", style: { background: "none", border: 0, color: "#38bdf8", fontSize: "13px", fontWeight: "600", cursor: "pointer", padding: 0 }, onclick: () => { mode = "recover"; render(); } }, "Forgot password?")
        ),
        el("button", { type: "submit", class: "btn lime wide", style: { width: "100%", height: "46px", borderRadius: "12px", background: "linear-gradient(135deg, #38bdf8, #2563eb)", color: "#fff", fontWeight: "700", fontSize: "15px", cursor: "pointer", border: 0, boxShadow: "0 8px 24px rgba(37,99,235,0.3)" } }, "Login")
      );

      form.onsubmit = async (e) => {
        e.preventDefault();
        const email = form.email.value;
        const password = form.password.value;
        const apiBase = '/api';
        try {
          const res = await fetch(`${apiBase}/auth/login.php`, {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ email, password, guest_id: getGuestId() })
          });
          const data = await res.json();
          if (data.success) {
            localStorage.setItem('spacix_token', data.token);
            localStorage.setItem('spacix_user', JSON.stringify(data.user));
            window.dispatchEvent(new Event('auth-change'));
            toast(`Welcome back, ${data.user.name}!`);
            location.hash = '#/';
          } else {
            toast(data.error || 'Login failed', { error: true });
          }
        } catch (err) {
          toast('Network or server error during login', { error: true });
        }
      };

      const footer = el("div", { style: { textAlign: "center", marginTop: "16px", fontSize: "14px", color: "#9b9ba3" } },
        "Don't have an account? ",
        el("button", { type: "button", style: { background: "none", border: 0, color: "#38bdf8", fontWeight: "600", cursor: "pointer", padding: 0 }, onclick: () => { mode = "register"; render(); } }, "Sign Up")
      );

      const divider = el("div", { style: { display: "flex", alignItems: "center", gap: "14px", margin: "20px 0", color: "#52525b", fontSize: "13px" } },
        el("div", { style: { flex: 1, height: "1px", background: "#222227" } }),
        "or continue with",
        el("div", { style: { flex: 1, height: "1px", background: "#222227" } })
      );

      const svgIcon = (paths, vb = "0 0 24 24") => {
        const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        s.setAttribute("viewBox", vb);
        s.setAttribute("width", "20");
        s.setAttribute("height", "20");
        s.innerHTML = paths;
        return s;
      };
      const googleImg = svgIcon('<path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.05 3.02l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.19-2.08H12z"/><path fill="#4285F4" d="M12 22c2.7 0 4.97-.9 6.62-2.43l-3.31-2.57c-.9.6-2.04.96-3.31.96-2.54 0-4.7-1.72-5.47-4.03H3.12v2.65C4.76 19.83 8.12 22 12 22z"/><path fill="#FBBC05" d="M6.53 13.93A6.01 6.01 0 0 1 6.2 12c0-.67.12-1.32.33-1.93V7.42H3.12A10 10 0 0 0 2 12c0 1.61.39 3.14 1.12 4.58l3.41-2.65z"/><path fill="#34A853" d="M12 6.04c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 3.05 14.7 2 12 2 8.12 2 4.76 4.17 3.12 7.42l3.41 2.65C7.3 7.76 9.46 6.04 12 6.04z"/>');
      const appleImg = svgIcon('<path fill="#f4f4f5" d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/>');
      const facebookImg = svgIcon('<path fill="#1877F2" d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"/>');

      const socials = el("div", { style: { display: "flex", justifyContent: "center", gap: "14px" } },
        el("button", { type: "button", class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          toast("Google OAuth is not enabled. Please sign in with email and password.", { error: true });
        } }, googleImg),
        el("button", { type: "button", class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          toast("Apple OAuth is not enabled. Please sign in with email and password.", { error: true });
        } }, appleImg),
        el("button", { type: "button", class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          toast("Facebook OAuth is not enabled. Please sign in with email and password.", { error: true });
        } }, facebookImg)
      );

      formWrap.append(backLink, title, subtitle, form, footer, divider, socials);
    } else if (mode === "register") {
      const backLink = el("button", { type: "button", style: { background: "none", border: 0, color: "#9b9ba3", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", padding: 0, marginBottom: "16px" }, onclick: () => { mode = "signin"; render(); } }, icon("left"), "Back to Login");
      const title = el("h2", { class: "display", style: { fontSize: "28px", margin: "0 0 8px", color: "#fff" } }, "< CREATE ACCOUNT");
      const subtitle = el("p", { class: "dim", style: { fontSize: "13.5px", margin: "0 0 24px" } }, "Dream beyond the frame. Shape what doesn't exist.");
      
      const form = el("form", { style: { display: "grid", gap: "16px" } },
        el("div", { class: "field" },
          el("input", { type: "text", name: "name", placeholder: "Full Name", required: true, style: { width: "100%", height: "46px", padding: "0 16px", borderRadius: "12px", background: "#18181c", border: "1px solid #2a2a30", color: "#fff", font: "inherit", outline: "none" } })
        ),
        el("div", { class: "field" },
          el("input", { type: "email", name: "email", placeholder: "Email Address", required: true, style: { width: "100%", height: "46px", padding: "0 16px", borderRadius: "12px", background: "#18181c", border: "1px solid #2a2a30", color: "#fff", font: "inherit", outline: "none" } })
        ),
        el("div", { class: "field" },
          el("input", { type: "password", name: "password", placeholder: "Password", required: true, style: { width: "100%", height: "46px", padding: "0 16px", borderRadius: "12px", background: "#18181c", border: "1px solid #2a2a30", color: "#fff", font: "inherit", outline: "none" } })
        ),
        el("button", { type: "submit", class: "btn lime wide", style: { height: "46px", borderRadius: "12px", background: "linear-gradient(135deg, #38bdf8, #2563eb)", color: "#fff", fontWeight: "700", fontSize: "15px", cursor: "pointer", border: 0 } }, "Sign Up")
      );

      form.onsubmit = async (e) => {
        e.preventDefault();
        const name = form.name.value;
        const email = form.email.value;
        const password = form.password.value;
        try {
          const res = await fetch('/api/auth/register.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ name, email, password, guest_id: getGuestId() })
          });
          const data = await res.json();
          if (data.success) {
            localStorage.setItem('spacix_token', data.token);
            localStorage.setItem('spacix_user', JSON.stringify(data.user));
            window.dispatchEvent(new Event('auth-change'));
            toast('Account created successfully!');
            location.hash = '#/';
          } else {
            toast(data.error || 'Registration failed', { error: true });
          }
        } catch (err) {
          toast('Network or server error during registration', { error: true });
        }
      };

      formWrap.append(backLink, title, subtitle, form);
    } else if (mode === "recover") {
      const backLink = el("button", { type: "button", style: { background: "none", border: 0, color: "#9b9ba3", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", padding: 0, marginBottom: "16px" }, onclick: () => { mode = "signin"; render(); } }, icon("left"), "Back to Login");
      const title = el("h2", { class: "display", style: { fontSize: "28px", margin: "0 0 8px", color: "#fff" } }, "< RESET PASSWORD");
      const subtitle = el("p", { class: "dim", style: { fontSize: "13.5px", margin: "0 0 24px" } }, "Enter your email address and we'll send you password recovery instructions.");
      
      const form = el("form", { style: { display: "grid", gap: "16px" } },
        el("div", { class: "field" },
          el("input", { type: "email", name: "email", placeholder: "Email Address", required: true, style: { width: "100%", height: "46px", padding: "0 16px", borderRadius: "12px", background: "#18181c", border: "1px solid #2a2a30", color: "#fff", font: "inherit", outline: "none" } })
        ),
        el("button", { type: "submit", class: "btn lime wide", style: { height: "46px", borderRadius: "12px", background: "linear-gradient(135deg, #38bdf8, #2563eb)", color: "#fff", fontWeight: "700", fontSize: "15px", cursor: "pointer", border: 0 } }, "Send Recovery Link")
      );

      form.onsubmit = async (e) => {
        e.preventDefault();
        try {
          await fetch('/api/auth/recover.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: form.email.value })
          });
          toast('If an account exists, recovery instructions have been sent.');
          mode = "signin";
          render();
        } catch (err) {
          toast('Recovery request submitted');
        }
      };

      formWrap.append(backLink, title, subtitle, form);
    }
  }

  render();
  card.append(logoWrap, formWrap);
  container.append(card);
  return { node: container, active: "auth", dispose: () => {} };
}
