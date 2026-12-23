/* =========================================================
   接手 · 内部登录 / 申请使用页交互
   ========================================================= */
(function () {
  const A = window.JS && window.JS.api;
  if (!A) return;

  const $ = (id) => document.getElementById(id);
  const els = {
    tabLogin: $("tabLogin"), tabRegister: $("tabRegister"),
    authPanel: $("authPanel"), pendingBox: $("pendingBox"), pendingEmail: $("pendingEmail"), pendingBack: $("pendingBack"),
    loginForm: $("loginForm"), registerForm: $("registerForm"),
    loginEmail: $("loginEmail"), loginPassword: $("loginPassword"), loginSubmit: $("loginSubmit"),
    regName: $("regName"), regEmail: $("regEmail"), regPassword: $("regPassword"), regPassword2: $("regPassword2"), regSubmit: $("regSubmit"),
    title: $("authTitle"), sub: $("authSub"), alert: $("authAlert"), sessionInfo: $("sessionInfo"),
  };
  let pendingEmailValue = "";

  function esc(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function nextUrl() {
    try {
      const raw = new URLSearchParams(window.location.search).get("next") || "index.html";
      if (/^[a-z]+:/i.test(raw) || raw.startsWith("//")) return "index.html";
      return raw;
    } catch (err) { return "index.html"; }
  }

  function showAlert(message, tone) {
    if (!els.alert) return;
    els.alert.className = "auth-alert is-" + (tone || "error");
    els.alert.textContent = message;
    els.alert.hidden = false;
  }
  function hideAlert() { if (els.alert) { els.alert.hidden = true; els.alert.textContent = ""; } }

  function switchTab(tab) {
    const isLogin = tab !== "register";
    els.pendingBox.hidden = true;
    els.authPanel.hidden = false;
    els.tabLogin.classList.toggle("is-active", isLogin);
    els.tabRegister.classList.toggle("is-active", !isLogin);
    els.tabLogin.setAttribute("aria-selected", String(isLogin));
    els.tabRegister.setAttribute("aria-selected", String(!isLogin));
    els.loginForm.hidden = !isLogin;
    els.registerForm.hidden = isLogin;
    els.title.textContent = isLogin ? "登录" : "申请使用";
    els.sub.textContent = isLogin ? "仅已通过管理员批准的成员可以登录。" : "提交后需管理员批准，批准前无法登录。";
    hideAlert();
    window.setTimeout(() => {
      const first = isLogin ? els.loginEmail : els.regName;
      if (first) first.focus({ preventScroll: true });
    }, 30);
  }

  function setBusy(btn, busy, text) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.textContent = busy ? "请稍候…" : text;
  }

  function renderSessionInfo() {
    const s = A.getSession();
    if (!s || !s.user) {
      els.sessionInfo.hidden = true;
      els.sessionInfo.innerHTML = "";
      return;
    }
    els.sessionInfo.hidden = false;
    els.sessionInfo.innerHTML = "当前已登录：<strong>" + esc(s.user.name || "已登录") + "</strong> · " + esc(s.user.email || "") +
      ' <a class="auth-link-btn" href="' + esc(nextUrl()) + '">返回应用 →</a>' +
      ' <button class="btn-link" type="button" id="sessionLogout">退出当前账号</button>';
    const out = document.getElementById("sessionLogout");
    if (out) out.addEventListener("click", function () {
      A.logout();
      renderSessionInfo();
      showAlert("已退出当前账号，可以登录其他账号。", "info");
    });
  }

  function showPending(email) {
    pendingEmailValue = email;
    els.authPanel.hidden = true;
    els.pendingBox.hidden = false;
    els.pendingEmail.textContent = "请等待管理员批准。批准后，直接用 " + email + " 和刚才设置的密码在这里登录。";
    hideAlert();
  }

  async function submitLogin(e) {
    e.preventDefault();
    hideAlert();
    const email = els.loginEmail.value.trim();
    const pwd = els.loginPassword.value;
    if (!email) return showAlert("请输入邮箱");
    if (!pwd) return showAlert("请输入密码");
    setBusy(els.loginSubmit, true, "登录");
    try {
      await A.login(email, pwd);
      try { window.sessionStorage.setItem("jieshou_after_auth", "1"); } catch (err) { /* ignore */ }
      window.location.href = nextUrl();
    } catch (err) {
      showAlert(A.friendlyError(err), "error");
      setBusy(els.loginSubmit, false, "登录");
    }
  }

  async function submitRegister(e) {
    e.preventDefault();
    hideAlert();
    const name = els.regName.value.trim();
    const email = els.regEmail.value.trim().toLowerCase();
    const password = els.regPassword.value;
    const passwordConfirm = els.regPassword2.value;
    if (!name) return showAlert("请填写你的称呼");
    if (!email) return showAlert("请填写邮箱");
    if (password.length < 8) return showAlert("密码至少 8 位");
    if (password !== passwordConfirm) return showAlert("两次输入的密码不一致");
    setBusy(els.regSubmit, true, "提交中…");
    try {
      const res = await A.register({ name: name, email: email, password: password, passwordConfirm: passwordConfirm });
      if (res && res.approved) {
        await A.login(email, password);
        try { window.sessionStorage.setItem("jieshou_after_auth", "1"); } catch (err) { /* ignore */ }
        window.location.href = nextUrl();
        return;
      }
      showPending(email);
      setBusy(els.regSubmit, false, "提交使用申请");
    } catch (err) {
      showAlert(A.friendlyError(err), "error");
      setBusy(els.regSubmit, false, "提交使用申请");
    }
  }

  function bind() {
    els.tabLogin.addEventListener("click", () => switchTab("login"));
    els.tabRegister.addEventListener("click", () => switchTab("register"));
    const toReg = document.getElementById("toRegisterLink");
    const toLogin = document.getElementById("toLoginLink");
    if (toReg) toReg.addEventListener("click", () => switchTab("register"));
    if (toLogin) toLogin.addEventListener("click", () => switchTab("login"));
    els.loginForm.addEventListener("submit", submitLogin);
    els.registerForm.addEventListener("submit", submitRegister);
    els.pendingBack.addEventListener("click", function () {
      switchTab("login");
      if (pendingEmailValue) els.loginEmail.value = pendingEmailValue;
      els.loginPassword.value = "";
      els.loginPassword.focus({ preventScroll: true });
    });
    renderSessionInfo();
    try {
      const reason = new URLSearchParams(window.location.search).get("reason");
      if (reason === "expired") showAlert("登录已过期，请重新登录。", "info");
      else if (reason === "suspended") showAlert("账号已被管理员停用，请联系管理员恢复访问。", "error");
      else if (reason === "logout") showAlert("已退出登录。", "info");
    } catch (err) { /* ignore */ }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
