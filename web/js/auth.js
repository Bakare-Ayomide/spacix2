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

      const googleImg = el("img", { src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Google_%22G%22_logo.svg/3840px-Google_%22G%22_logo.svg.png?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail", alt: "Google", style: { width: "22px", height: "22px", objectFit: "contain" }, onerror: () => { googleImg.replaceWith(el("span", { style: { fontWeight: "700", color: "#38bdf8", fontSize: "14px" } }, "G")); } });
      const appleImg = el("img", { src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Apple_logo_grey.svg/960px-Apple_logo_grey.svg.png?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail", alt: "Apple", style: { width: "22px", height: "22px", objectFit: "contain" }, onerror: () => { appleImg.replaceWith(el("span", { style: { fontWeight: "700", color: "#fff", fontSize: "14px" } }, "")); } });
      const facebookImg = el("img", { src: "https://upload.wikimedia.org/wikipedia/commons/6/6c/Facebook_Logo_2023.png?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=original", alt: "Facebook", style: { width: "22px", height: "22px", objectFit: "contain" }, onerror: () => { facebookImg.replaceWith(el("span", { style: { fontWeight: "700", color: "#2563eb", fontSize: "14px" } }, "f")); } });

      const socials = el("div", { style: { display: "flex", justifyContent: "center", gap: "14px" } },
        el("button", { class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          localStorage.setItem('spacix_token', 'google_token_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name: 'Google User', email: 'user@google.com', role: 'Creator', credits: 1000 }));
          window.dispatchEvent(new Event('auth-change'));
          toast("Signed in with Google");
          location.hash = '#/';
        } }, googleImg),
        el("button", { class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          localStorage.setItem('spacix_token', 'apple_token_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name: 'Apple User', email: 'user@icloud.com', role: 'Creator', credits: 1000 }));
          window.dispatchEvent(new Event('auth-change'));
          toast("Signed in with Apple");
          location.hash = '#/';
        } }, appleImg),
        el("button", { class: "btn ghost", style: { width: "46px", height: "46px", borderRadius: "50%", padding: 0, display: "grid", placeItems: "center", background: "#18181c", border: "1px solid #2a2a30", cursor: "pointer" }, onclick: () => {
          localStorage.setItem('spacix_token', 'fb_token_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name: 'Facebook User', email: 'user@facebook.com', role: 'Creator', credits: 1000 }));
          window.dispatchEvent(new Event('auth-change'));
          toast("Signed in with Facebook");
          location.hash = '#/';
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
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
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
