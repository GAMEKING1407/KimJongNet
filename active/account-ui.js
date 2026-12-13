(() => {
  // 1. Inject dark-mode styles matching your browser UI
  const style = document.createElement("style");
  style.textContent = `
    #acc-trigger {
      display: flex; align-items: center; gap: 8px;
      background: #1a1a1a; color: #e5e5e5; border: 1px solid #2b2b2b;
      border-radius: 10px; padding: 8px 12px; font-family: system-ui, sans-serif;
      font-size: 13px; cursor: pointer; width: 100%; box-sizing: border-box;
      transition: background 0.15s, border-color 0.15s;
    }
    #acc-trigger:hover { background: #242424; border-color: #3d3d3d; }
    #acc-avatar {
      width: 24px; height: 24px; border-radius: 50%; background: #2c2c2c;
      display: grid; place-items: center; font-weight: 600; font-size: 12px; color: #fff;
    }
    #acc-overlay {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.72);
      backdrop-filter: blur(4px); display: none; place-items: center; z-index: 99999;
      font-family: system-ui, sans-serif;
    }
    #acc-overlay.open { display: grid; }
    #acc-modal {
      background: #141414; color: #f0f0f0; border: 1px solid #2a2a2a;
      border-radius: 14px; width: 320px; padding: 22px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.8);
    }
    #acc-modal h3 { margin: 0 0 14px; font-size: 16px; font-weight: 600; }
    .acc-tabs { display: flex; gap: 6px; margin-bottom: 14px; }
    .acc-tab {
      flex: 1; padding: 7px; border-radius: 8px; border: 1px solid #262626;
      background: #1a1a1a; color: #999; cursor: pointer; font-size: 12px;
    }
    .acc-tab.active { background: #2a2a2a; color: #fff; border-color: #444; }
    .acc-input {
      width: 100%; box-sizing: border-box; background: #1c1c1c; color: #fff;
      border: 1px solid #2e2e2e; border-radius: 8px; padding: 9px 11px;
      margin-bottom: 10px; font-size: 13px; outline: none;
    }
    .acc-input:focus { border-color: #555; }
    .acc-btn {
      width: 100%; padding: 9px; border-radius: 8px; border: none;
      background: #e5e5e5; color: #111; font-weight: 600; font-size: 13px;
      cursor: pointer; margin-top: 4px;
    }
    .acc-btn:hover { background: #ffffff; }
    .acc-btn.danger { background: #2a1818; color: #ff6b6b; border: 1px solid #442222; }
    #acc-err { color: #ff6b6b; font-size: 12px; min-height: 16px; margin-bottom: 6px; }
  `;
  document.head.appendChild(style);

  // 2. Build Sidebar Button & Modal HTML
  const trigger = document.createElement("button");
  trigger.id = "acc-trigger";
  trigger.innerHTML = `<div id="acc-avatar">?</div><span id="acc-label">Sign In</span>`;

  const overlay = document.createElement("div");
  overlay.id = "acc-overlay";
  overlay.innerHTML = `
    <div id="acc-modal">
      <div id="acc-logged-out">
        <div class="acc-tabs">
          <button class="acc-tab active" data-mode="login">Login</button>
          <button class="acc-tab" data-mode="register">Register</button>
        </div>
        <form id="acc-form">
          <input class="acc-input" id="acc-user" placeholder="Username" autocomplete="username" required />
          <input class="acc-input" id="acc-pass" type="password" placeholder="Password" autocomplete="current-password" required />
          <div id="acc-err"></div>
          <button class="acc-btn" type="submit" id="acc-submit">Login</button>
        </form>
      </div>
      <div id="acc-logged-in" style="display:none;">
        <h3 id="acc-welcome">Signed in</h3>
        <p style="font-size:12px;color:#888;margin:0 0 14px;">Playlists, tabs & settings auto-sync to your account.</p>
        <button class="acc-btn danger" id="acc-logout">Log Out</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Mount trigger button into your sidebar (fallback to top-left fixed if no #sidebar exists)
  const sidebar = document.querySelector("#sidebar, .sidebar, nav");
  if (sidebar) {
    sidebar.appendChild(trigger);
  } else {
    Object.assign(trigger.style, {
      position: "fixed",
      bottom: "12px",
      left: "12px",
      width: "180px",
      zIndex: "9999",
    });
    document.body.appendChild(trigger);
  }

  // 3. State & Event Logic
  let mode = "login";
  let currentUser = null;

  const setUI = (user) => {
    currentUser = user;
    const avatar = document.getElementById("acc-avatar");
    const label = document.getElementById("acc-label");
    const loggedOutView = document.getElementById("acc-logged-out");
    const loggedInView = document.getElementById("acc-logged-in");

    if (user) {
      avatar.textContent = user.username[0].toUpperCase();
      label.textContent = user.username;
      document.getElementById("acc-welcome").textContent = `@${user.username}`;
      loggedOutView.style.display = "none";
      loggedInView.style.display = "block";
    } else {
      avatar.textContent = "?";
      label.textContent = "Sign In";
      loggedOutView.style.display = "block";
      loggedInView.style.display = "none";
    }
    window.dispatchEvent(new CustomEvent("auth:change", { detail: user }));
  };

  trigger.onclick = () => {
    document.getElementById("acc-err").textContent = "";
    overlay.classList.add("open");
  };
  overlay.onclick = (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  };

  overlay.querySelectorAll(".acc-tab").forEach((tab) => {
    tab.onclick = () => {
      overlay
        .querySelectorAll(".acc-tab")
        .forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      mode = tab.dataset.mode;
      document.getElementById("acc-submit").textContent =
        mode === "login" ? "Login" : "Create Account";
      document.getElementById("acc-err").textContent = "";
    };
  });

  document.getElementById("acc-form").onsubmit = async (e) => {
    e.preventDefault();
    const username = document.getElementById("acc-user").value;
    const password = document.getElementById("acc-pass").value;
    const errEl = document.getElementById("acc-err");

    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();

    if (!res.ok) {
      errEl.textContent = data.error || "Authentication failed";
      return;
    }

    overlay.classList.remove("open");
    await checkSession();
  };

  document.getElementById("acc-logout").onclick = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUI(null);
    overlay.classList.remove("open");
  };

  async function checkSession() {
    const res = await fetch("/api/auth/me");
    if (res.ok) {
      const { user } = await res.json();
      setUI(user);
    } else {
      setUI(null);
    }
  }

  // 4. Global helper so your music app & browser tabs can sync easily
  window.AccountSync = {
    getUser: () => currentUser,
    async save(partialData) {
      if (!currentUser) return null;
      const res = await fetch("/api/auth/sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(partialData),
      });
      if (res.ok) {
        const { data } = await res.json();
        currentUser.data = data;
        return data;
      }
      return null;
    },
  };

  checkSession();
})();
