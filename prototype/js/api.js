/* =========================================================
   接手 · 云服务客户端（账号 / 会话 / 请求）
   只负责 PocketBase HTTP 通信与登录态持久化，不依赖页面与数据层。
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const AUTH_KEY = "jieshou_auth_v1";
  const API_BASE_KEY = "jieshou_api_base";
  // 默认不内置任何服务器地址：自托管同源部署会自动使用当前站点；本地开发用 ?api= 指定。
  const DEFAULT_BASE = "";
  // 本机离线模式：由 index.html?local=1 启动（安卓离线包默认如此）：不登录、不联网、数据只存本机。
  const LOCAL_MODE = /(?:^|[?&])local=1(?:&|$)/.test(String(window.location.search || ""));
  JS.LOCAL_MODE = LOCAL_MODE;

  function normalizeBase(url) {
    return String(url || "").trim().replace(/\/+$/, "");
  }

  function isLocalPreviewHost(host) {
    return /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i.test(String(host || ""));
  }

  function getBase() {
    let base = "";
    try { base = window.localStorage.getItem(API_BASE_KEY) || ""; } catch (err) { /* ignore */ }
    if (!base) {
      try {
        const q = new URLSearchParams(window.location.search).get("api");
        if (q) { base = q; setBase(q); }
      } catch (err) { /* ignore */ }
    }
    if (!base) {
      try {
        const loc = window.location;
        if (/^https?:$/.test(loc.protocol) && !isLocalPreviewHost(loc.hostname)) base = loc.origin;
      } catch (err) { /* ignore */ }
    }
    return normalizeBase(base || DEFAULT_BASE);
  }

  function setBase(url) {
    const v = normalizeBase(url);
    if (!v) return;
    try { window.localStorage.setItem(API_BASE_KEY, v); } catch (err) { /* ignore */ }
  }

  function decodeExp(token) {
    try {
      const part = String(token || "").split(".")[1];
      if (!part) return 0;
      const pad = part.replace(/-/g, "+").replace(/_/g, "/");
      const padded = pad + "===".slice((pad.length + 3) % 4);
      const json = JSON.parse(window.atob(padded));
      return Number(json.exp) ? Number(json.exp) * 1000 : 0;
    } catch (err) { return 0; }
  }

  function sessionFromAuth(data) {
    if (!data || !data.token || !data.record) return null;
    const r = data.record;
    return {
      token: data.token,
      user: { id: r.id, email: r.email || "", name: r.name || "" },
      expiresAt: decodeExp(data.token),
    };
  }

  function getSession() {
    try {
      const raw = window.localStorage.getItem(AUTH_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !s.token || !s.user) return null;
      return s;
    } catch (err) { return null; }
  }

  function setSession(session) {
    try {
      if (!session) window.localStorage.removeItem(AUTH_KEY);
      else window.localStorage.setItem(AUTH_KEY, JSON.stringify(session));
    } catch (err) { /* ignore */ }
    try { window.dispatchEvent(new CustomEvent("jieshou:auth", { detail: { loggedIn: !!session } })); } catch (err) { /* ignore */ }
    return session;
  }

  function updateUser(patch) {
    const s = getSession();
    if (!s || !patch) return s;
    s.user = Object.assign({}, s.user, patch);
    return setSession(s);
  }

  function clearSession() { setSession(null); }
  function getUser() { const s = getSession(); return s ? s.user : null; }
  function isLoggedIn() { return !!getSession(); }

  function authError(code, message) {
    const e = new Error(message || "请先登录");
    e.code = code || "auth_required";
    e.isAuth = true;
    return e;
  }

  function parseBody(text) {
    if (!text) return {};
    try { return JSON.parse(text); } catch (err) { return { raw: text }; }
  }

  async function rawRequest(path, opts) {
    const o = opts || {};
    const headers = {};
    if (o.body !== undefined) headers["Content-Type"] = "application/json";
    if (o.token) headers.Authorization = o.token;
    let res;
    try {
      res = await window.fetch(getBase() + path, {
        method: o.method || "GET",
        headers,
        body: o.body === undefined ? undefined : JSON.stringify(o.body),
      });
    } catch (err) {
      const e = new Error("无法连接服务器，请检查网络或 Tailscale 是否已连接");
      e.code = "network";
      e.isNetwork = true;
      throw e;
    }
    const text = await res.text();
    const data = parseBody(text);
    if (!res.ok) {
      const err = new Error((data && data.message) || ("请求失败（HTTP " + res.status + "）"));
      err.status = res.status;
      err.code = data && data.code ? data.code : "";
      err.data = data;
      throw err;
    }
    return data;
  }

  let refreshing = null;
  async function refresh() {
    if (refreshing) return refreshing;
    const s = getSession();
    if (!s || !s.token) throw authError("auth_required", "请先登录");
    refreshing = (async () => {
      try {
        const d = await rawRequest("/api/collections/users/auth-refresh", { method: "POST", token: s.token });
        const next = sessionFromAuth(d);
        if (!next) throw authError("auth_expired", "登录已过期，请重新登录");
        setSession(next);
        return next;
      } catch (err) {
        if (err && (err.isNetwork || err.code === "network")) throw err;
        clearSession();
        throw authError("auth_expired", "登录已过期，请重新登录");
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function ensureFresh() {
    const s = getSession();
    if (!s) throw authError("auth_required", "请先登录");
    const exp = s.expiresAt || decodeExp(s.token);
    if (exp && exp - Date.now() < 5 * 60 * 1000) {
      return refresh();
    }
    return s;
  }

  async function request(path, opts) {
    const o = Object.assign({}, opts || {});
    if (o.auth === false) return rawRequest(path, { method: o.method, body: o.body });
    let s = getSession();
    if (!s) throw authError("auth_required", "请先登录");
    try {
      await ensureFresh();
      s = getSession() || s;
    } catch (err) {
      if (err && (err.isNetwork || err.code === "network")) throw err;
      throw err;
    }
    try {
      return await rawRequest(path, { method: o.method, body: o.body, token: s.token });
    } catch (err) {
      if (err.status === 401 && !o._retried) {
        try {
          const next = await refresh();
          return await rawRequest(path, { method: o.method, body: o.body, token: next.token });
        } catch (refreshErr) {
          if (refreshErr && (refreshErr.isNetwork || refreshErr.code === "network")) throw err;
          throw refreshErr;
        }
      }
      throw err;
    }
  }

  async function register(payload) {
    const email = String(payload.email || "").trim().toLowerCase();
    const password = String(payload.password || "");
    const name = String(payload.name || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("请输入有效的邮箱地址");
    if (!name) throw new Error("请填写你的称呼");
    if (password.length < 8) throw new Error("密码至少 8 位");
    if (payload.passwordConfirm !== undefined && payload.passwordConfirm !== password) throw new Error("两次输入的密码不一致");
    const res = await rawRequest("/api/jieshou/account/register", {
      method: "POST",
      body: { email, password, passwordConfirm: password, name },
    });
    return res;
  }

  async function login(email, password) {
    const identity = String(email || "").trim().toLowerCase();
    const pwd = String(password || "");
    if (!identity) throw new Error("请输入邮箱");
    if (!pwd) throw new Error("请输入密码");
    const d = await rawRequest("/api/jieshou/account/login", {
      method: "POST",
      body: { email: identity, password: pwd },
    });
    const s = sessionFromAuth(d);
    if (!s) throw new Error("登录响应异常，请稍后重试");
    setSession(s);
    return s;
  }

  async function registerAndLogin(payload) {
    const res = await register(payload);
    if (!res || !res.approved) {
      const e = new Error("注册已提交，请等待管理员批准后再登录");
      e.code = "pending_approval";
      e.pending = true;
      throw e;
    }
    return login(payload.email, payload.password);
  }

  function logout() { clearSession(); }

  function friendlyError(err) {
    if (!err) return "操作失败，请稍后重试";
    if (err.isNetwork || err.code === "network" || err.name === "TypeError") {
      return "无法连接服务器，请检查网络后再试。";
    }
    const msg = String(err.message || "");
    if (err.code === "pending_approval") return "注册已提交，正在等待管理员批准。批准后直接用这个邮箱登录即可。";
    if (err.code === "account_suspended") {
      if (err.status === 403 && /尚未通过管理员批准或已被停用/.test(msg)) return "账号已被管理员停用，无法继续使用；请联系管理员恢复访问。";
      return "账号已被管理员停用，请联系管理员恢复访问。";
    }
    if (err.code === "invalid_credentials") return "邮箱或密码不正确，请重新输入。";
    if (err.code === "email_exists") return "这个邮箱已经注册过，请直接登录；忘记密码请联系管理员。";
    if (err.code === "password_mismatch") return "两次输入的密码不一致。";
    if (err.code === "invalid_password") return "密码至少 8 位。";
    if (err.code === "invalid_email") return "邮箱格式不正确，请检查后重试。";
    if (err.code === "invalid_name") return "请填写你的称呼。";
    if (err.code === "admin_only") return "只有超级管理员可以执行这个操作。";
    if (err.code === "cannot_revoke_admin" || err.code === "cannot_reject_admin") return "不能停用或删除超级管理员账号。";
    if (err.code === "no_membership") return "当前账号还没有加入家庭。";
    if (err.code === "owner_only") return "只有妈妈（数据所有者）可以完成这个操作。";
    if (err.code === "read_only") return "只读成员不能修改家庭数据。";
    if (err.status === 401) return "邮箱或密码不正确，或登录已过期，请重新登录。";
    if (err.status === 429 || err.status === 503) return "操作太频繁，请稍后再试。";
    if (msg && !/^Failed to|^Something went wrong/i.test(msg)) return msg;
    return "请求失败，请稍后重试。";
  }

  JS.api = {
    AUTH_KEY, API_BASE_KEY, DEFAULT_BASE,
    getBase, setBase, getSession, setSession, clearSession, updateUser, getUser, isLoggedIn, decodeExp,
    register, login, registerAndLogin, logout, refresh, ensureFresh, request, rawRequest,
    friendlyError,
  };
})();
