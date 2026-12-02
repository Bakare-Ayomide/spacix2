// SPACIX Authentication View (Sign In, Register, Password Recovery)
import { el, icon, toast } from "./util.js";
import { t } from "./i18n.js";

export function authView() {
  const container = el("div", { class: "view auth-root" });
  const wrap = el("div", { class: "auth-container" });

  const card = el("div", { class: "auth-card" });
  const logo = el("div", { class: "logo" }, icon("spark"), el("span", {}, "SPACIX STUDIO"));
  
  const tabs = el("div", { class: "tabs mb" },
    el("button", { class: "tab-btn active", id: "tab-signin", onclick: () => switchTab("signin") }, "Sign In"),
    el("button", { class: "tab-btn", id: "tab-register", onclick: () => switchTab("register") }, "Register"),
    el("button", { class: "tab-btn", id: "tab-recover", onclick: () => switchTab("recover") }, "Reset")
  );

  const formContainer = el("div", { class: "auth-form-wrap" });

  function switchTab(mode) {
    card.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    card.querySelector(`#tab-${mode}`).classList.add("active");
    formContainer.replaceChildren(mode === "signin" ? renderSignInForm() : mode === "register" ? renderRegisterForm() : renderRecoverForm());
  }

  function renderSignInForm() {
    const f = el("form", { class: "auth-form" },
      el("div", { class: "field" },
        el("label", {}, "Email Address"),
        el("input", { type: "email", name: "email", placeholder: "earr.music@gmail.com", required: true })
      ),
      el("div", { class: "field" },
        el("label", {}, "Password"),
        el("input", { type: "password", name: "password", placeholder: "••••••••", required: true })
      ),
      el("button", { class: "generate wide mt", type: "submit" }, "Sign In to SPACIX")
    );

    f.onsubmit = async (e) => {
      e.preventDefault();
      const email = f.email.value;
      const password = f.password.value;
      try {
        const res = await fetch('/api/auth/login.php', {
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
        // Fallback local authentication for preview
        if (email === "earr.music@gmail.com" && password === "@f33rinimi") {
          localStorage.setItem('spacix_token', 'local_token_admin');
          localStorage.setItem('spacix_user', JSON.stringify({ name: 'Alex Rivers', email, role: 'Super Admin', credits: 50000 }));
          toast("Signed in successfully (Offline mode)");
          location.hash = '#/';
        } else {
          toast('Network or server error during login', { error: true });
        }
      }
    };
    return f;
  }

  function renderRegisterForm() {
    const f = el("form", { class: "auth-form" },
      el("div", { class: "field" },
        el("label", {}, "Full Name"),
        el("input", { type: "text", name: "name", placeholder: "Alex Rivers", required: true })
      ),
      el("div", { class: "field" },
        el("label", {}, "Email Address"),
        el("input", { type: "email", name: "email", placeholder: "you@domain.com", required: true })
      ),
      el("div", { class: "field" },
        el("label", {}, "Password"),
        el("input", { type: "password", name: "password", placeholder: "••••••••", required: true })
      ),
      el("button", { class: "generate wide mt", type: "submit" }, "Create Free Account")
    );

    f.onsubmit = async (e) => {
      e.preventDefault();
      const name = f.name.value;
      const email = f.email.value;
      const password = f.password.value;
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
    return f;
  }

  function renderRecoverForm() {
    const f = el("form", { class: "auth-form" },
      el("p", { class: "dim" }, "Enter your email address and we'll send you password recovery instructions."),
      el("div", { class: "field" },
        el("label", {}, "Email Address"),
        el("input", { type: "email", name: "email", placeholder: "you@domain.com", required: true })
      ),
      el("button", { class: "generate wide mt", type: "submit" }, "Send Recovery Link")
    );

    f.onsubmit = async (e) => {
      e.preventDefault();
      const email = f.email.value;
      try {
        await fetch('/api/auth/recover.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        toast('If an account exists, recovery instructions have been sent.');
        switchTab('signin');
      } catch (err) {
        toast('Recovery request submitted');
      }
    };
    return f;
  }

  formContainer.append(renderSignInForm());
  card.append(logo, tabs, formContainer);
  wrap.append(card);
  container.append(wrap);

  return { node: container, active: "auth", dispose: () => {} };
}
