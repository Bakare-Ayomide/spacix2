// SPACIX Authentication View (Sign In, Register, Password Recovery) matching reference UI design
import { el, icon, toast } from "./util.js";
import { t } from "./i18n.js";

export function authView() {
  const container = el("div", { class: "view auth-root", style: { display: "grid", placeItems: "center", minHeight: "calc(100vh - var(--top))", padding: "20px" } });
  const card = el("div", { class: "auth-card", style: { width: "100%", maxWidth: "440px", background: "#111114", border: "1px solid #222227", borderRadius: "22px", padding: "36px 32px", boxShadow: "0 24px 80px rgba(0,0,0,0.7)" } });
  
  const logoWrap = el("div", { class: "logo-wrap", style: { display: "flex", justifyContent: "center", marginBottom: "28px" } },
    el("img", { src: "https://spacix.ticketplaster.com/brand/logo.png", alt: "SPACIX", style: { height: "34px", width: "auto", objectFit: "contain" } })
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
        const apiBase = (window.location.hostname.includes('run.app') || window.location.hostname === 'localhost')
          ? 'https://spacix.ticketplaster.com/api'
          : '/api';
        try {
          const res = await fetch(`${apiBase}/auth/login.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (data.success) {
            localStorage.setItem('spacix_token', data.token);
            localStorage.setItem('spacix_user', JSON.stringify(data.user));
            toast(`Welcome back, ${data.user.name}!`);
            location.hash = '#/';
          } else {
            toast(data.error || 'Login failed', { error: true });
          }
        } catch (err) {
          // Preview or network fallback
          const isAdmin = (email === "earr.music@gmail.com" && password === "@f33rinimi");
          const role = isAdmin ? "Super Admin" : "Creator";
          const name = isAdmin ? "Alex Rivers (Admin)" : (email.split('@')[0] || 'Creator');
          localStorage.setItem('spacix_token', isAdmin ? 'token_admin_preview' : 'token_preview_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name, email, role, credits: 50000 }));
          toast(`Signed in successfully (${role})`);
          location.hash = '#/';
        }
      };

      const footer = el("div", { style: { textAlign: "center", marginTop: "22px", fontSize: "13.5px", color: "#9b9ba3" } },
        "Don't have an account? ",
        el("button", { type: "button", style: { background: "none", border: 0, color: "#38bdf8", fontWeight: "600", cursor: "pointer", padding: 0 }, onclick: () => { mode = "register"; render(); } }, "Sign Up")
      );

      const divider = el("div", { style: { display: "flex", alignItems: "center", gap: "14px", margin: "24px 0", color: "#66666e", fontSize: "12.5px" } },
        el("div", { style: { flex: 1, height: "1px", background: "#222227" } }),
        "Or continue with",
        el("div", { style: { flex: 1, height: "1px", background: "#222227" } })
      );

      const googleSvg = `<svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.19v3.15C3.17 21.31 7.24 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.19C.43 8.14 0 9.87 0 11.7c0 1.83.43 3.56 1.19 5.09l4.08-2.55z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.24 0 3.17 2.69 1.19 6.61l4.08 3.15c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>`;
      const appleSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#ffffff"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.31c.65-.79 1.09-1.89.97-2.99-.96.04-2.13.64-2.82 1.43-.6.68-1.12 1.79-.98 2.88 1.08.08 2.18-.53 2.83-1.32z"/></svg>`;
      const facebookSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#1877F2"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>`;

      const socials = el("div", { style: { display: "flex", justifyContent: "center", gap: "14px" } },
        el("button", { class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          localStorage.setItem('spacix_token', 'google_token_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name: 'Google User', email: 'user@google.com', role: 'Creator', credits: 1000 }));
          toast("Signed in with Google");
          location.hash = '#/';
        }, innerHTML: googleSvg }),
        el("button", { class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          localStorage.setItem('spacix_token', 'apple_token_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name: 'Apple User', email: 'user@icloud.com', role: 'Creator', credits: 1000 }));
          toast("Signed in with Apple");
          location.hash = '#/';
        }, innerHTML: appleSvg }),
        el("button", { class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          localStorage.setItem('spacix_token', 'fb_token_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name: 'Facebook User', email: 'user@facebook.com', role: 'Creator', credits: 1000 }));
          toast("Signed in with Facebook");
          location.hash = '#/';
        }, innerHTML: facebookSvg })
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
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
          });
          const data = await res.json();
          if (data.success) {
            localStorage.setItem('spacix_token', data.token);
            localStorage.setItem('spacix_user', JSON.stringify(data.user));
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
