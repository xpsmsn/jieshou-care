/* =========================================================
   接手 · 账号与同步视图（内部版）
   我的页云同步卡片 / 账号中心 / 绑定身份 / 进入已有家庭 / 冲突处理
   云端邀请与成员管理 / 超级管理员用户审批
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const U = JS.util;
  const V = JS.views;
  const icon = (name, cls) => V.icon(name, cls);
  const pill = (text, tone) => V.pill(text, tone);
  const esc = U.esc;

  function getSync() { return JS.sync || null; }
  function getApi() { return JS.api || null; }
  function pad(n) { return String(n).padStart(2, "0"); }

  function syncTimeLabel(iso) {
    if (!iso) return "尚未同步";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "尚未同步";
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    return sameDay ? `今天 ${pad(d.getHours())}:${pad(d.getMinutes())}` : `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function dateLabel(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }

  function kindTone(kind) {
    return { local: "blue", unbound: "warn", synced: "primary", syncing: "blue", offline: "warn", conflict: "danger", error: "danger" }[kind] || "blue";
  }
  function kindIcon(kind) {
    return { local: "cloud", unbound: "cloud", synced: "cloud", syncing: "reset", offline: "cloud", conflict: "alert", error: "alert" }[kind] || "cloud";
  }
  function kindPill(kind, st) {
    if (kind === "local") return "未登录";
    if (kind === "unbound") return st.hasMembership ? "待进入" : "待绑定";
    if (kind === "syncing") return "同步中";
    if (kind === "offline") return "离线";
    if (kind === "conflict") return "待处理";
    if (kind === "error") return "同步失败";
    if (st && st.readonly) return "只读";
    return "已同步";
  }

  function localSummary(state) {
    const parts = [];
    if (state.sessions && state.sessions.length) parts.push(`胎动 ${state.sessions.length} 条`);
    if (state.visits && state.visits.length) parts.push(`产检 ${state.visits.length} 条`);
    if (state.newbornEvents && state.newbornEvents.length) parts.push(`照护 ${state.newbornEvents.length} 条`);
    if (state.growths && state.growths.length) parts.push(`成长 ${state.growths.length} 条`);
    return parts.length ? parts.join(" · ") : "还没有记录（仅档案）";
  }

  /* =========================================================
     我的页：云同步卡片
     ========================================================= */
  function cloudCardHTML(state, ui) {
    const sync = getSync();
    if (!sync) return "";
    if (JS.LOCAL_MODE) return localCardHTML(state, ui);
    const st = sync.getStatus();
    const meta = sync.getMetaView();
    const user = sync.getUser();
    const mem = sync.getMembership();
    const bound = sync.isBound();
    const tone = kindTone(st.kind);
    let title = "账号与同步";
    let sub = "请先登录";
    let metaLines = [];
    let actions = "";

    if (!user && !JS.api.getSession()) {
      title = "账号与同步";
      sub = "登录后使用";
      actions = `<a class="btn btn--soft btn--sm" href="login.html">去登录</a>`;
    } else if (!bound) {
      if (mem) {
        title = "进入家庭";
        sub = `账号已绑定「${mem.familyName}」，需要确认进入`;
        actions = `<button class="btn btn--sm" type="button" data-action="open-enter-family">进入已有家庭</button><button class="btn btn--ghost btn--sm" type="button" data-action="open-account">账号</button>`;
      } else {
        title = "还没有家庭";
        sub = "创建家庭并绑定本机数据，或用邀请码加入家人";
        actions = `<button class="btn btn--sm" type="button" data-action="open-bind">开始绑定</button><button class="btn btn--ghost btn--sm" type="button" data-action="open-account">账号</button>`;
      }
    } else {
      title = mem ? mem.familyName : "我的家庭";
      sub = `${mem ? (mem.roleLabel || mem.role) : ""} · ${st.text}`;
      metaLines.push(`上次同步：${esc(syncTimeLabel(meta.lastSyncAt))}`);
      actions = `<button class="btn btn--soft btn--sm" type="button" data-action="sync-now">${icon("reset", "icon--sm")} 同步</button><button class="btn btn--ghost btn--sm" type="button" data-action="open-account">账号</button>`;
      if (st.kind === "conflict") {
        actions = `<button class="btn btn--danger btn--sm" type="button" data-action="open-conflict">${icon("alert", "icon--sm")} 处理冲突（${st.count}）</button>` + actions;
      }
    }

    return `<section class="cloud-card cloud-card--${st.kind}" aria-label="账号与同步">
      <div class="cloud-head">
        <span class="quick-icon tone-${tone}">${icon(kindIcon(st.kind))}</span>
        <div class="cloud-title-wrap"><h3>${esc(title)}</h3><p>${esc(sub)}</p></div>
        <span class="sync-pill sync-pill--${st.kind}"><i></i>${esc(kindPill(st.kind, st))}</span>
      </div>
      ${metaLines.length ? `<div class="cloud-meta">${metaLines.map((l) => `<span>${l}</span>`).join("")}</div>` : ""}
      <div class="cloud-actions">${actions}</div>
    </section>`;
  }

  /* =========================================================
     我的页（本机离线模式）：数据边界 + 视角切换
     ========================================================= */
  function localCardHTML(state, ui) {
    const role = (ui && ui.viewRole) || "dad";
    const seg = [["mom", "妈妈"], ["dad", "爸爸"], ["viewer", "祖辈"]]
      .map(([key, label]) => `<button class="role-seg-btn${role === key ? " is-on" : ""}" type="button" data-action="set-view-role" data-role="${key}" aria-pressed="${role === key}">${label}</button>`)
      .join("");
    return `<section class="cloud-card cloud-card--local" aria-label="本机离线版">
      <div class="cloud-head">
        <span class="quick-icon tone-primary">${icon("shield")}</span>
        <div class="cloud-title-wrap"><h3>本机离线版</h3><p>记录只保存在这台设备，不上传任何服务器</p></div>
        <span class="sync-pill sync-pill--local"><i></i>本机</span>
      </div>
      <div class="cloud-meta"><span>本机已有：${esc(localSummary(state))}</span></div>
      <div class="local-role">
        <span class="local-role-label">当前视角</span>
        <div class="role-seg" role="group" aria-label="切换视角">${seg}</div>
      </div>
      <p class="form-note">妈妈与爸爸都能查看、记录和编辑全部内容；祖辈只读；视角只影响界面文案与按钮，不改变本机数据。同一台设备一家人共用时，随时可在这里切换。换手机前请先用下面按钮导出 JSON 备份。</p>
      <div class="cloud-actions">
        <button class="btn btn--soft btn--sm" type="button" data-action="export-data">${icon("download", "icon--sm")} 导出备份</button>
        <button class="btn btn--ghost btn--sm" type="button" data-action="open-data">数据与备份</button>
      </div>
    </section>`;
  }

  /* =========================================================
     我的页：超级管理员入口卡片
     ========================================================= */
  function adminCardHTML(state, ui) {
    const sync = getSync();
    if (!sync || !sync.isAdmin || !sync.isAdmin()) return "";
    return `<section class="cloud-card admin-card" aria-label="内部管理">
      <div class="cloud-head">
        <span class="quick-icon tone-purple">${icon("shield")}</span>
        <div class="cloud-title-wrap"><h3>内部管理</h3><p>批准内部成员使用，停用或删除账号，避免应用外传。</p></div>
        <span class="sync-pill sync-pill--admin">超级管理员</span>
      </div>
      <div class="cloud-actions"><button class="btn btn--soft btn--sm" type="button" data-action="open-admin">用户审批</button></div>
    </section>`;
  }

  /* =========================================================
     账号中心（精简）
     ========================================================= */
  function accountSheet(state, ui) {
    const sync = getSync();
    const api = getApi();
    if (!sync || !api.getSession()) {
      return {
        kicker: "账号", title: "未登录",
        body: `<div class="list-plain"><a class="btn btn--full" href="login.html">去登录</a></div>`,
        footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
      };
    }
    const user = sync.getUser() || {};
    const st = sync.getStatus();
    const meta = sync.getMetaView();
    const mem = sync.getMembership();
    const bound = sync.isBound();
    const roleLabel = mem ? (mem.roleLabel || mem.role) : "";

    let familyBlock = "";
    if (!bound) {
      if (mem) {
        familyBlock = `<div class="alert-card alert-card--warn">${icon("info")}<div><strong>账号已绑定「${esc(mem.familyName)}」</strong><p>这台设备还没有进入该家庭。进入后会用云端家庭数据替换本机记录。</p></div></div>
          <div class="list-plain" style="margin-top:10px"><button class="btn btn--full" type="button" data-action="open-enter-family">进入已有家庭</button></div>`;
      } else {
        familyBlock = `<div class="card card--soft" style="border-radius:16px"><p class="sheet-hint">账号还没有加入家庭。可以创建家庭并绑定本机数据，或用家人发来的邀请码加入。</p></div>
          <div class="list-plain" style="margin-top:10px"><button class="btn btn--full" type="button" data-action="open-bind">绑定家庭</button></div>`;
      }
    } else {
      const rows = [
        `<div class="kv-row"><span>同步状态</span><strong>${esc(st.text)}</strong></div>`,
        `<div class="kv-row"><span>上次同步</span><strong>${esc(syncTimeLabel(meta.lastSyncAt))}</strong></div>`,
      ];
      if (meta.lastConflicts && meta.lastConflicts.at) rows.push(`<div class="kv-row"><span>上次冲突</span><strong>${esc(syncTimeLabel(meta.lastConflicts.at))} 已处理 ${esc(String(meta.lastConflicts.count))} 处</strong></div>`);
      familyBlock = `<div class="account-family-card">
          <div class="account-family-top"><div><span class="eyebrow">我的家庭</span><h3>${esc(mem.familyName)}</h3></div>${pill(roleLabel, sync.getRole() === "owner" ? "accent" : "primary")}</div>
          ${mem.displayName ? `<div class="visit-meta">${pill("称呼：" + mem.displayName, "blue")}</div>` : ""}
        </div>
        <div class="kv-list" style="margin-top:10px">${rows.join("")}</div>
        <div class="list-plain" style="margin-top:10px">
          <button class="btn btn--soft btn--full" type="button" data-action="sync-now">${icon("reset")} 立即同步</button>
          ${st.kind === "conflict" ? `<button class="btn btn--danger btn--full" type="button" data-action="open-conflict">处理冲突（${st.count} 处）</button>` : ""}
        </div>
        ${sync.isManager() ? (() => {
          const curId = mem.identity || (mem.role === "owner" ? "mom" : mem.role === "co-caregiver" ? "dad" : "viewer");
          const isMomNow = curId === "mom";
          return `<div class="identity-box">
            <div class="identity-box-copy"><strong>我在家庭里的身份</strong><span>当前：${isMomNow ? "妈妈（数据所有者）" : "爸爸（共同照护者）"}${mem.isOwner && !isMomNow ? " · 家庭管理员" : ""}</span></div>
            <button class="btn btn--ghost btn--sm" type="button" data-action="switch-identity" data-identity="${isMomNow ? "dad" : "mom"}">切换为${isMomNow ? "爸爸" : "妈妈"}</button>
          </div>
          <p class="form-note">${isMomNow ? "切换为爸爸后，界面会变为爸爸（共同照护者），仍保留家庭管理员权限；孕期与照护记录和妈妈一致，双方都可查看与记录。" : "切换为妈妈前请确认家里还没有其他妈妈账号；每个家庭最多一位妈妈（数据所有者）。"}</p>`;
        })() : ""}`;
    }

    return {
      kicker: "账号",
      title: "账号与家庭",
      subtitle: "登录状态已保存在这台设备",
      body: `<div class="account-sheet">
        <div class="account-user-card">
          <span class="avatar avatar--green">${esc(String(user.name || user.email || "我").slice(0, 1))}</span>
          <div class="account-user-main"><strong>${esc(user.name || "已登录用户")}</strong><span>${esc(user.email || "")}</span></div>
          ${sync.isAdmin && sync.isAdmin() ? pill("超级管理员", "accent") : pill("已登录", "primary")}
        </div>
        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>家庭身份</h3></div></div>
          ${familyBlock}
        </section>
        <div class="list-plain" style="margin-top:4px"><button class="btn btn--ghost btn--danger btn--full" type="button" data-action="logout-account">退出登录</button></div>
        <p class="sheet-note">退出后需重新登录；本机记录会保留，但不再自动同步。</p>
      </div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     绑定身份：创建家庭 / 加入家庭
     ========================================================= */
  function bindSheet(state, ui) {
    const sync = getSync();
    if (!sync) return accountSheet(state, ui);
    if (sync.getMembership()) return enterFamilySheet(state, ui);
    const user = sync.getUser() || {};
    const defaultName = (user.name || (state.profile && state.profile.motherName) || "").trim() || "我";
    const defaultFamily = `${defaultName}的家`;
    return {
      kicker: "开始使用",
      title: "加入或创建一个家庭",
      subtitle: "与家人共用一份照护记录",
      full: true,
      body: `<div class="account-sheet">
        <div class="tip-card">${icon("info")}<p><b>本机当前：</b>${esc(localSummary(state))}。创建家庭会把本机内容上传为家庭初始数据；加入家庭会用家人的云端数据替换本机，不上传本机内容。</p></div>

        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>创建新家庭</h3><p>创建者作为妈妈（数据所有者）</p></div></div>
          <form id="familyCreateForm" class="card form" autocomplete="off">
            <div class="field"><label for="fcName">家庭名称</label><input id="fcName" name="name" type="text" maxlength="40" value="${esc(defaultFamily)}" placeholder="例如：小满的家" required></div>
            <div class="field"><label for="fcDisplay">你的称呼</label><input id="fcDisplay" name="displayName" type="text" maxlength="20" value="${esc(defaultName)}" placeholder="例如：章鱼" required></div>
            <div class="field"><span class="field-label">你在家庭里的身份</span><div class="chip-group">${V.chipRadio("identity", "mom", false, "妈妈 · 数据所有者")}${V.chipRadio("identity", "dad", false, "爸爸 · 共同照护者")}</div><span class="auth-hint">创建者会成为家庭管理员；即使选择爸爸也能邀请和管理家人，但看不到妈妈的私密健康记录。</span></div>
            <button class="btn btn--full" type="submit">创建家庭并开始使用</button>
          </form>
        </section>

        <section class="sheet-section">
          <div class="section-divider"><span>已有家人创建了家庭</span></div>
          <form id="familyJoinForm" class="card form" autocomplete="off">
            <div class="field"><label for="fjCode">8 位邀请码</label><input id="fjCode" name="code" type="text" maxlength="12" autocapitalize="characters" spellcheck="false" placeholder="向家人要邀请码" style="text-transform:uppercase;letter-spacing:0.12em;font-weight:800" required></div>
            <div class="field"><label for="fjDisplay">你的称呼</label><input id="fjDisplay" name="displayName" type="text" maxlength="20" value="${esc(defaultName)}" placeholder="例如：周航 / 奶奶" required></div>
            <button class="btn btn--soft btn--full" type="submit">输入邀请码并加入</button>
          </form>
        </section>
      </div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">稍后再说</button>`,
    };
  }

  function enterFamilySheet(state, ui) {
    const sync = getSync();
    if (!sync) return accountSheet(state, ui);
    const mem = sync.getMembership();
    if (!mem) return bindSheet(state, ui);
    const roleLabel = mem.roleLabel || mem.role;
    return {
      kicker: "进入家庭",
      title: `加入「${mem.familyName}」`,
      subtitle: `你的角色：${roleLabel}`,
      body: `<div class="account-sheet">
        <div class="privacy-lock-card"><span class="privacy-lock-icon">${icon("cloud")}</span><h3>这台设备上有另一份本机记录</h3><p>进入后会改用家人共享的云端数据；这台设备当前的本机记录（${esc(localSummary(state))}）会被替换，不在本机的记录不会丢。${sync.getRole() === "viewer" ? "祖辈角色只能查看共享内容。" : ""}</p></div>
        <div class="list-plain" style="margin-top:12px"><button class="btn btn--full" type="button" data-action="enter-existing-family">用云端数据替换本机并进入</button></div>
      </div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     冲突处理
     ========================================================= */
  function conflictSheet(state, ui) {
    const sync = getSync();
    const pending = sync ? sync.getPendingConflict() : null;
    if (!pending) {
      return {
        kicker: "同步冲突", title: "没有待处理的冲突",
        body: `<div class="privacy-lock-card"><span class="privacy-lock-icon">${icon("check")}</span><h3>目前一致</h3><p>如果刚完成合并，可以再同步一次确认云端是否有新变化。</p></div>`,
        footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">关闭</button><button class="btn" type="button" data-action="sync-now">立即同步</button>`,
      };
    }
    const items = pending.conflicts.map((c, i) => {
      const d = sync.describeConflict(c);
      return `<div class="conflict-item">
        <div class="conflict-head"><span class="conflict-index">${i + 1}</span><strong>${esc(d.label)}</strong></div>
        <div class="conflict-path">${esc(c.path)}</div>
        <label class="conflict-choice"><input type="radio" name="cf-${i}" value="remote" checked><span class="conflict-radio"></span><span class="conflict-choice-main"><b>用云端版本</b><em>${esc(d.remoteText)}</em></span></label>
        <label class="conflict-choice"><input type="radio" name="cf-${i}" value="local"><span class="conflict-radio"></span><span class="conflict-choice-main"><b>用本机版本</b><em>${esc(d.localText)}</em></span></label>
      </div>`;
    }).join("");
    return {
      kicker: "同步冲突",
      title: "云端与本机同时改了同一处",
      subtitle: `共 ${pending.conflicts.length} 处 · 请逐项选择保留哪一版`,
      full: true,
      body: `<form id="conflictForm" class="form conflict-form">
        <div class="alert-card alert-card--warn">${icon("alert")}<div><strong>请确认后合并</strong><p>选择后会按你的选择合并并上传；没有选的一律先用云端版本。</p></div></div>
        <div class="conflict-list">${items}</div>
      </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">稍后处理</button><button class="btn" type="submit" form="conflictForm">合并并同步</button>`,
    };
  }

  /* =========================================================
     云端邀请与成员
     ========================================================= */
  function expireLabel(iso) {
    const t = Date.parse(iso || "");
    if (!t) return "长期有效";
    const ms = t - Date.now();
    if (ms <= 0) return "已过期";
    const h = Math.round(ms / 3600000);
    if (h < 24) return `约 ${Math.max(1, Math.round(ms / 60000))} 分钟后过期`;
    return `约 ${Math.round(h / 24)} 天后过期`;
  }

  function cloudInviteSheet(state, ui) {
    const sync = getSync();
    if (!sync || !sync.isBound()) return accountSheet(state, ui);
    const meta = sync.getMetaView();
    const memberList = sync.getMembers();
    const invites = sync.getInvites();
    const offline = meta.network === "offline" || (typeof navigator !== "undefined" && navigator.onLine === false);
    const rows = memberList.map((m) => `<div class="family-row">
        <span class="avatar avatar--sm ${m.role === "co-caregiver" ? "avatar--green" : m.role === "viewer" ? "avatar--blue" : ""}">${esc(String(m.displayName || "?").slice(0, 1))}</span>
        <div class="family-main"><div class="family-name">${esc(m.displayName || "家庭成员")} ${pill(m.roleLabel || m.role, m.role === "owner" ? "accent" : "primary")}</div><div class="family-detail">${m.joinedAt ? `加入于 ${esc(dateLabel(m.joinedAt))}` : ""}</div></div>
        ${(m.role !== "owner" && !m.isOwner) ? `<button class="med-edit" type="button" data-action="cloud-remove-member" data-id="${esc(m.id)}" aria-label="移除${esc(m.displayName || "成员")}">${icon("trash")}</button>` : pill("管理员", "accent")}
      </div>`).join("");

    const inviteRows = invites.length ? invites.map((inv) => `<div class="invite-row">
        <div class="invite-main"><div class="invite-code">${esc(inv.code)}</div><div class="invite-meta">${pill(inv.role === "co-caregiver" ? "共同照护者" : "祖辈只读", inv.role === "co-caregiver" ? "primary" : "blue")}${pill(expireLabel(inv.expiresAt), "warn")}</div></div>
        <div class="invite-actions"><button class="btn btn--soft btn--xs" type="button" data-action="copy-invite-code" data-code="${esc(inv.code)}">复制</button><button class="btn btn--ghost btn--xs" type="button" data-action="cloud-revoke-invite" data-id="${esc(inv.id)}">作废</button></div>
      </div>`).join("") : `<div class="card card--soft"><p class="sheet-hint">还没有有效邀请码，选择角色后生成一个发给家人。</p></div>`;

    return {
      kicker: "家庭成员",
      title: "邀请家人",
      subtitle: "邀请码一次有效，请只发给家人",
      full: true,
      body: `<div class="account-sheet">
        ${offline ? `<div class="alert-card alert-card--warn">${icon("cloud")}<div><strong>当前离线</strong><p>成员与邀请码来自上次同步；联网后才能生成或停用。</p></div></div>` : ""}
        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>家庭成员</h3><p>共 ${memberList.length} 位</p></div></div>
          <div class="card" style="padding:4px 14px"><div class="family-list">${rows || `<p class="sheet-hint">暂未获取到成员，请联网后重试。</p>`}</div></div>
        </section>

        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>生成邀请码</h3><p>每个邀请码只能加入一次</p></div></div>
          <form id="cloudInviteForm" class="card form" autocomplete="off">
            <div class="field"><span class="field-label">加入后的身份</span><div class="chip-group">${V.chipRadio("role", "owner", !memberList.some((m) => m.identity === "mom" || m.role === "owner"), "妈妈 · 数据所有者")}${V.chipRadio("role", "co-caregiver", memberList.some((m) => m.identity === "mom" || m.role === "owner"), "爸爸 · 共同照护者")}${V.chipRadio("role", "viewer", false, "祖辈 · 只读")}</div></div>
            <div class="field-row"><div class="field"><label for="invHours">有效期</label><select id="invHours" name="hours" class="select-input"><option value="24">24 小时</option><option value="72">3 天</option><option value="168" selected>7 天</option><option value="720">30 天</option></select></div><div class="field"><label for="invNote">备注（可选）</label><input id="invNote" name="note" type="text" maxlength="40" placeholder="例如：给爸爸"></div></div>
            <p class="form-note">共同照护者可记录照护、产检和家庭待办，但看不到妈妈的营养、用药、症状与未共享心情；祖辈只读。</p>
            <button class="btn btn--full" type="submit">生成邀请码</button>
          </form>
        </section>

        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>有效邀请码</h3><p>家人登录后选择“输入邀请码并加入”</p></div></div>
          <div class="invite-list">${inviteRows}</div>
        </section>
      </div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     超级管理员：内部用户审批
     ========================================================= */
  function adminSheet(state, ui) {
    const sync = getSync();
    if (!sync || !sync.isAdmin || !sync.isAdmin()) {
      return { kicker: "内部管理", title: "仅超级管理员可查看", body: `<div class="privacy-lock-card"><span class="privacy-lock-icon">${icon("lock")}</span><h3>无权限</h3><p>该页面只对超级管理员开放。</p></div>`, footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>` };
    }
    const loading = ui.adminUsers === null;
    const all = ui.adminUsers || [];
    const pending = all.filter((u) => !u.approved && !u.approvedAt && !u.isAdmin);
    const approved = all.filter((u) => u.approved);
    const suspended = all.filter((u) => !u.approved && !!u.approvedAt && !u.isAdmin);
    const tab = ["pending", "approved", "suspended"].includes(ui.adminTab) ? ui.adminTab : "pending";
    const list = tab === "pending" ? pending : tab === "approved" ? approved : suspended;

    const tabBtn = (key, label, count) => `<button class="mini-tab ${tab === key ? "is-active" : ""}" type="button" data-action="set-admin-tab" data-tab="${key}">${label} ${count}</button>`;

    function rowActions(u) {
      if (u.isAdmin) return pill("超级管理员", "accent");
      if (!u.approved && !u.approvedAt) {
        return `<button class="btn btn--soft btn--xs" type="button" data-action="admin-approve" data-id="${esc(u.id)}">批准</button><button class="btn btn--ghost btn--xs" type="button" data-action="admin-reject" data-id="${esc(u.id)}">拒绝</button>`;
      }
      if (u.approved) {
        return `<button class="btn btn--ghost btn--xs" type="button" data-action="admin-revoke" data-id="${esc(u.id)}">停用</button>`;
      }
      return `<button class="btn btn--soft btn--xs" type="button" data-action="admin-approve" data-id="${esc(u.id)}">恢复访问</button>`;
    }

    const rows = list.map((u) => `<div class="admin-row">
        <span class="avatar avatar--sm ${u.approved ? "avatar--green" : u.isAdmin ? "avatar--accent" : ""}">${esc(String(u.name || u.email || "?").slice(0, 1))}</span>
        <div class="admin-main">
          <div class="admin-name">${esc(u.name || "未填写称呼")} ${u.isAdmin ? pill("超级管理员", "accent") : u.approved ? pill("已批准", "primary") : u.approvedAt ? pill("已停用", "warn") : pill("待批准", "warn")}</div>
          <div class="admin-email">${esc(u.email || "")}</div>
          <div class="admin-meta">${u.created ? "申请于 " + esc(dateLabel(u.created)) : ""}${u.approvedAt ? " · 批准于 " + esc(dateLabel(u.approvedAt)) : ""}</div>
        </div>
        <div class="admin-actions">${rowActions(u)}</div>
      </div>`).join("");

    const emptyText = tab === "pending" ? "没有待批准的申请" : tab === "approved" ? "还没有已批准的成员" : "没有被停用的账号";
    const bodyInner = loading
      ? `<div class="card card--soft"><p class="sheet-hint">正在加载用户列表…</p></div>`
      : ui.adminError
        ? `<div class="alert-card alert-card--danger">${icon("alert")}<div><strong>加载失败</strong><p>${esc(ui.adminError)}</p></div></div>`
        : `${list.length ? `<div class="card admin-list" style="padding:4px 14px">${rows}</div>` : `<div class="card card--soft"><p class="sheet-hint">${emptyText}</p></div>`}`;

    return {
      kicker: "内部管理",
      title: "用户审批",
      subtitle: "批准后才能登录使用；停用后已登录设备会退出",
      full: true,
      body: `<div class="account-sheet admin-sheet">
        <div class="mini-tabs" role="tablist" aria-label="用户状态筛选" style="margin-top:2px">${tabBtn("pending", "待批准", pending.length)}${tabBtn("approved", "已批准", approved.length)}${tabBtn("suspended", "已停用", suspended.length)}</div>
        ${bodyInner}
        <p class="sheet-note">仅内部使用：不要把登录地址、邀请码或账号转发给外部人员。停用成员只阻止登录，不会自动把他从家庭中移除；如不再需要共享家庭数据，请妈妈在“邀请家人”中移除成员。</p>
      </div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  Object.assign(JS.views, {
    cloudCardHTML, adminCardHTML, accountSheet, bindSheet, enterFamilySheet, conflictSheet, cloudInviteSheet, adminSheet,
  });
})();
