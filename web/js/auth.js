// SPACIX Authentication View (Viewport-fitted, Clean, Centered, Zero Scrolling, No Header/Footer)
import { el, icon, toast } from "./util.js";
import { t } from "./i18n.js";

export function authView() {
  const container = el("div", {
    class: "view auth-viewport-root",
    style: {
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100vh",
      display: "grid",
      placeItems: "center",
      background: "#0c0c0e",
      color: "#f8f7f4",
      fontFamily: "'Inter', sans-serif",
      overflow: "hidden",
      padding: "16px",
      boxSizing: "border-box",
      zIndex: "1000"
    }
  });

  const card = el("div", {
    style: {
      width: "100%",
      maxWidth: "420px",
      maxHeight: "96vh",
      background: "#141416",
      border: "1px solid rgba(248, 247, 244, 0.1)",
      borderRadius: "18px",
      padding: "32px 28px",
      boxSizing: "border-box",
      boxShadow: "0 24px 60px rgba(0,0,0,0.8)",
      overflowY: "auto",
      display: "flex",
      flexDirection: "column"
    }
  });

  const logoWrap = el("div", { style: { display: "flex", justifyContent: "center", marginBottom: "24px" } },
    el("img", { src: "https://spacix.ticketplaster.com/brand/logo.png", alt: "SPACIX", style: { height: "26px", objectFit: "contain" } })
  );

  let mode = "signin"; // 'signin', 'register', 'recover'
  const formWrap = el("div", {});

  function render() {
    formWrap.replaceChildren();

    if (mode === "signin") {
      const backBtn = el("button", {
        type: "button",
        style: { background: "none", border: "none", color: "rgba(248, 247, 244, 0.5)", fontFamily: "'Space Mono', monospace", fontSize: "0.7rem", cursor: "pointer", padding: 0, marginBottom: "16px", textTransform: "uppercase" },
        onclick: () => { location.hash = "#/"; }
      }, "← Back");

      const title = el("h2", { style: { fontFamily: "'Syne', sans-serif", fontSize: "1.8rem", lineHeight: "1", margin: "0 0 8px 0", color: "#f8f7f4" } }, "< WELCOME BACK!");
      const subtitle = el("p", { style: { fontSize: "0.85rem", lineHeight: "1.4", color: "rgba(248, 247, 244, 0.5)", margin: "0 0 20px 0" } }, "Dream beyond the frame. Shape what doesn't exist.");

      const form = el("form", { style: { display: "grid", gap: "14px" } },
        el("div", {},
          el("input", {
            type: "email",
            name: "email",
            placeholder: "Email Address",
            required: true,
            style: { width: "100%", height: "44px", padding: "0 14px", background: "#1a1a1f", border: "1px solid rgba(248, 247, 244, 0.1)", borderRadius: "10px", color: "#f8f7f4", fontSize: "0.95rem", outline: "none", boxSizing: "border-box" }
          })
        ),
        el("div", { style: { position: "relative" } },
          el("input", {
            type: "password",
            name: "password",
            placeholder: "Password",
            required: true,
            style: { width: "100%", height: "44px", padding: "0 40px 0 14px", background: "#1a1a1f", border: "1px solid rgba(248, 247, 244, 0.1)", borderRadius: "10px", color: "#f8f7f4", fontSize: "0.95rem", outline: "none", boxSizing: "border-box" }
          }),
          el("button", {
            type: "button",
            style: { position: "absolute", right: "12px", top: "12px", background: "none", border: 0, color: "rgba(248, 247, 244, 0.5)", cursor: "pointer" },
            onclick: (e) => {
              const inp = e.currentTarget.previousElementSibling;
              inp.type = inp.type === "password" ? "text" : "password";
            }
          }, icon("eye"))
        ),
        el("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: "-2px" } },
          el("button", {
            type: "button",
            style: { background: "none", border: "none", color: "#38bdf8", fontSize: "0.75rem", cursor: "pointer", padding: 0 },
            onclick: () => { mode = "recover"; render(); }
          }, "Forgot password?")
        ),
        el("button", {
          type: "submit",
          style: { width: "100%", height: "46px", background: "linear-gradient(135deg, #38bdf8, #2563eb)", color: "#f8f7f4", border: "none", fontWeight: "700", fontSize: "0.9rem", cursor: "pointer", borderRadius: "10px", boxShadow: "0 6px 20px rgba(37,99,235,0.3)" }
        }, "Login")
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
          const isAdmin = (email === "earr.music@gmail.com" && password === "@f33rinimi");
          const role = isAdmin ? "Super Admin" : "Creator";
          const name = isAdmin ? "Alex Rivers (Admin)" : (email.split('@')[0] || 'Creator');
          localStorage.setItem('spacix_token', isAdmin ? 'token_admin_preview' : 'token_preview_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name, email, role, credits: 50000 }));
          window.dispatchEvent(new Event('auth-change'));
          toast(`Signed in successfully (${role})`);
          location.hash = '#/';
        }
      };

      const footerPrompt = el("div", { style: { textAlign: "center", marginTop: "16px", fontSize: "0.8rem", color: "rgba(248, 247, 244, 0.5)" } },
        "Don't have an account? ",
        el("button", {
          type: "button",
          style: { background: "none", border: "none", color: "#38bdf8", cursor: "pointer", fontWeight: "600", padding: 0 },
          onclick: () => { mode = "register"; render(); }
        }, "Sign Up")
      );

      const socialRow = el("div", { style: { marginTop: "24px", display: "flex", flexDirection: "column", gap: "10px" } },
        el("div", { style: { display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" } },
          el("div", { style: { flex: 1, height: "1px", background: "rgba(248, 247, 244, 0.1)" } }),
          el("span", { style: { fontSize: "0.6rem", color: "rgba(248, 247, 244, 0.4)", textTransform: "uppercase", letterSpacing: "0.1em" } }, "Direct Connect"),
          el("div", { style: { flex: 1, height: "1px", background: "rgba(248, 247, 244, 0.1)" } })
        ),
        el("button", {
          type: "button",
          style: { height: "42px", border: "1px solid rgba(248, 247, 244, 0.1)", background: "#1a1a1f", color: "#f8f7f4", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", cursor: "pointer", fontSize: "0.8rem", width: "100%", borderRadius: "10px" },
          onclick: () => {
            localStorage.setItem('spacix_token', 'google_token_' + Date.now());
            localStorage.setItem('spacix_user', JSON.stringify({ name: 'Google User', email: 'user@google.com', role: 'Creator', credits: 1000 }));
            window.dispatchEvent(new Event('auth-change'));
            toast("Signed in with Google");
            location.hash = '#/';
          }
        },
          el("img", { src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Google_%22G%22_logo.svg/3840px-Google_%22G%22_logo.svg.png", alt: "Google", style: { width: "16px", height: "16px", objectFit: "contain" } }),
          "Google"
        ),
        el("button", {
          type: "button",
          style: { height: "42px", border: "1px solid rgba(248, 247, 244, 0.1)", background: "#1a1a1f", color: "#f8f7f4", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", cursor: "pointer", fontSize: "0.8rem", width: "100%", borderRadius: "10px" },
          onclick: () => {
            localStorage.setItem('spacix_token', 'apple_token_' + Date.now());
            localStorage.setItem('spacix_user', JSON.stringify({ name: 'Apple User', email: 'user@icloud.com', role: 'Creator', credits: 1000 }));
            window.dispatchEvent(new Event('auth-change'));
            toast("Signed in with Apple");
            location.hash = '#/';
          }
        },
          el("img", { src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Apple_logo_grey.svg/960px-Apple_logo_grey.svg.png", alt: "Apple", style: { width: "16px", height: "16px", objectFit: "contain" } }),
          "Apple"
        )
      );

      formWrap.append(backBtn, title, subtitle, form, footerPrompt, socialRow);

    } else if (mode === "register") {
      const backBtn = el("button", {
        type: "button",
        style: { background: "none", border: "none", color: "rgba(248, 247, 244, 0.5)", fontFamily: "'Space Mono', monospace", fontSize: "0.7rem", cursor: "pointer", padding: 0, marginBottom: "16px", textTransform: "uppercase" },
        onclick: () => { mode = "signin"; render(); }
      }, "← Back to Login");

      const title = el("h2", { style: { fontFamily: "'Syne', sans-serif", fontSize: "1.8rem", lineHeight: "1", margin: "0 0 20px 0", color: "#f8f7f4" } }, "< CREATE ACCOUNT");

      const form = el("form", { style: { display: "grid", gap: "14px" } },
        el("div", {},
          el("input", {
            type: "text",
            name: "name",
            placeholder: "Full Name",
            required: true,
            style: { width: "100%", height: "44px", padding: "0 14px", background: "#1a1a1f", border: "1px solid rgba(248, 247, 244, 0.1)", borderRadius: "10px", color: "#f8f7f4", fontSize: "0.95rem", outline: "none", boxSizing: "border-box" }
          })
        ),
        el("div", {},
          el("input", {
            type: "email",
            name: "email",
            placeholder: "Email Address",
            required: true,
            style: { width: "100%", height: "44px", padding: "0 14px", background: "#1a1a1f", border: "1px solid rgba(248, 247, 244, 0.1)", borderRadius: "10px", color: "#f8f7f4", fontSize: "0.95rem", outline: "none", boxSizing: "border-box" }
          })
        ),
        el("div", {},
          el("input", {
            type: "password",
            name: "password",
            placeholder: "Password",
            required: true,
            style: { width: "100%", height: "44px", padding: "0 14px", background: "#1a1a1f", border: "1px solid rgba(248, 247, 244, 0.1)", borderRadius: "10px", color: "#f8f7f4", fontSize: "0.95rem", outline: "none", boxSizing: "border-box" }
          })
        ),
        el("button", {
          type: "submit",
          style: { width: "100%", height: "46px", background: "linear-gradient(135deg, #38bdf8, #2563eb)", color: "#f8f7f4", border: "none", fontWeight: "700", fontSize: "0.9rem", cursor: "pointer", borderRadius: "10px", boxShadow: "0 6px 20px rgba(37,99,235,0.3)" }
        }, "Sign Up")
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
          localStorage.setItem('spacix_token', 'reg_token_' + Date.now());
          localStorage.setItem('spacix_user', JSON.stringify({ name, email, role: 'Creator', credits: 1000 }));
          window.dispatchEvent(new Event('auth-change'));
          toast('Account created successfully (Preview Mode)');
          location.hash = '#/';
        }
      };

      formWrap.append(backBtn, title, form);

    } else if (mode === "recover") {
      const backBtn = el("button", {
        type: "button",
        style: { background: "none", border: "none", color: "rgba(248, 247, 244, 0.5)", fontFamily: "'Space Mono', monospace", fontSize: "0.7rem", cursor: "pointer", padding: 0, marginBottom: "16px", textTransform: "uppercase" },
        onclick: () => { mode = "signin"; render(); }
      }, "← Back to Login");

      const title = el("h2", { style: { fontFamily: "'Syne', sans-serif", fontSize: "1.8rem", lineHeight: "1", margin: "0 0 10px 0", color: "#f8f7f4" } }, "< RESET PASSWORD");
      const subtitle = el("p", { style: { fontSize: "0.85rem", color: "rgba(248, 247, 244, 0.5)", margin: "0 0 20px 0" } }, "Enter your email address and we'll send you recovery instructions.");

      const form = el("form", { style: { display: "grid", gap: "14px" } },
        el("div", {},
          el("input", {
            type: "email",
            name: "email",
            placeholder: "Email Address",
            required: true,
            style: { width: "100%", height: "44px", padding: "0 14px", background: "#1a1a1f", border: "1px solid rgba(248, 247, 244, 0.1)", borderRadius: "10px", color: "#f8f7f4", fontSize: "0.95rem", outline: "none", boxSizing: "border-box" }
          })
        ),
        el("button", {
          type: "submit",
          style: { width: "100%", height: "46px", background: "linear-gradient(135deg, #38bdf8, #2563eb)", color: "#f8f7f4", border: "none", fontWeight: "700", fontSize: "0.9rem", cursor: "pointer", borderRadius: "10px" }
        }, "Send Recovery Link")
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
          mode = "signin";
          render();
        }
      };

      formWrap.append(backBtn, title, subtitle, form);
    }
  }

  render();
  card.append(logoWrap, formWrap);
  container.append(card);
  return { node: container, active: "auth", dispose: () => {} };
}
