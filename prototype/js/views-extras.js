/* =========================================================
   接手 · 完整功能视图（本地完整版 v1.0）
   营养/用药 · 症状 · 孕期心情 · 呼吸练习 · 成长曲线 · 里程碑
   疫苗/体检 · 产检预约 · 提醒中心 · 家庭成员 · 出生信息
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const U = JS.util;
  const S = JS.store;
  const V = JS.views;
  const icon = (name, cls) => V.icon(name, cls);
  const pill = (text, tone) => V.pill(text, tone);
  const chipRadio = (name, value, checked, label) => V.chipRadio(name, value, checked, label);
  const esc = U.esc;

  const TODAY = () => U.dateKey(new Date());

  function lockSheet(title, text) {
    return {
      kicker: "只读查看",
      title,
      body: `<div class="privacy-lock-card"><span class="privacy-lock-icon">${icon("lock")}</span><h3>当前为祖辈只读身份</h3><p>${esc(text)}</p><p class="sheet-hint">这部分健康与心情记录仅家庭成员（爸爸 / 妈妈）可以查看和记录；祖辈只能查看今日摘要与交接卡。</p></div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     营养与用药
     ========================================================= */
  function photosSheet(state, ui) {
    const slots = JS.views.PHOTO_SLOTS || [];
    const canEdit = ui.viewRole === "mom" || ui.viewRole === "dad";
    const customCount = slots.filter((s) => !!(state.photos || {})[s.key]).length;
    const rows = slots.map((s) => {
      const custom = !!(state.photos || {})[s.key];
      return `<div class="photo-slot ${custom ? "is-custom" : ""}">
        <div class="photo-slot-preview"><img src="${esc(JS.views.photoSrc(state, s.key))}" alt=""></div>
        <div class="photo-slot-meta">
          <strong>${esc(s.label)}</strong>
          <span>${esc(s.desc)} · ${custom ? "已用你的照片" : "默认示例图"}</span>
          <div class="photo-slot-actions">
            ${canEdit
              ? `<label class="btn btn--soft btn--xs photo-upload">${icon("camera")}${custom ? "换一张" : "上传照片"}<input type="file" accept="image/*" data-photo-input="${s.key}" hidden></label>${custom ? `<button class="btn btn--ghost btn--xs" type="button" data-action="reset-photo" data-slot="${s.key}">恢复默认</button>` : ""}`
              : `<span class="sheet-hint">只读身份不可修改</span>`}
          </div>
        </div>
      </div>`;
    }).join("");
    return {
      kicker: "相册与封面",
      title: "用你们自己的照片",
      subtitle: "上传后会自动压缩并随家庭同步；可随时恢复默认图片",
      full: true,
      body: `<div class="photo-album-note">${icon("image")}<p><b>${customCount ? `已替换 ${customCount} 张` : "现在用的是免费商用示例图"}</b> 默认图片来自 Pexels 免费商用图库；换成你们的孕肚照、宝宝小手、早餐或家里的窗边，会更有“这是我们家”的感觉。照片只保存在家庭云端。</p></div>
        <div class="photo-slots">${rows}</div>
        <p class="sheet-hint" style="margin-top:10px">支持 JPG / PNG / WebP；每张压缩到约 700–900px 宽、几十 KB，避免拖慢同步。照片会同步给同家庭的成员；恢复默认不会删除手机里的原图。</p>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  const MEAL_META = [
    { key: "breakfast", label: "早餐", hint: "07–09 点" },
    { key: "lunch", label: "午餐", hint: "11–13 点" },
    { key: "dinner", label: "晚餐", hint: "17–19 点" },
    { key: "snack", label: "加餐", hint: "饿了就记" },
  ];

  function nutritionSheet(state, ui) {
    if (ui.viewRole !== "mom" && ui.viewRole !== "dad") return lockSheet("营养与用药", "营养、饮水和用药提醒仅家庭成员（爸爸 / 妈妈）可以查看和记录。");

    const now = new Date();
    const log = S.getNutritionLog(now) || { water: 0, note: "" };
    const plans = S.getMedPlans(state.stage);
    const med = S.getMedSummary(state.stage, now);
    const stageName = state.stage === "pregnancy" ? "孕期" : "产后";
    const summary = S.getDayNutritionSummary(now);
    const nextMeal = MEAL_META.find((m) => !summary.meals[m.key]) || null;

    const mealRows = MEAL_META.map((m) => {
      const l = summary.meals[m.key];
      const itemText = l ? l.items.map((x) => `${esc(x.name)}${x.qty > 1 ? " ×" + x.qty : ""}`).join("、") : "还没有记";
      return `<button class="meal-line ${l ? "is-filled" : ""}" type="button" data-action="open-meal" data-meal="${m.key}">
        <span class="meal-line-side"><strong>${m.label}</strong><em>${l ? esc(U.formatTime(l.at)) : m.hint}</em></span>
        <span class="meal-line-main"><b>${itemText}</b><em>${l ? `约 ${l.kcal} 千卡 · 蛋白 ${l.protein} 克` : "点开点选食物"}</em></span>
        <span class="meal-line-add">${l ? "修改" : "＋ 记"}</span>
      </button>`;
    }).join("");

    const medRows = plans.map((p) => {
      const taken = S.isMedTaken(p.id, now);
      const off = p.enabled === false;
      return `<div class="med-row ${taken ? "is-done" : ""} ${off ? "is-off" : ""}">
        <button class="check ${taken ? "is-done" : ""}" type="button" data-action="toggle-med-taken" data-id="${p.id}" ${off ? "disabled" : ""} aria-label="${taken ? "标记为未服" : "标记为已服"}">${icon("check")}</button>
        <div class="med-main">
          <div class="med-top"><strong>${esc(p.time)} · ${esc(p.title)}</strong><span class="med-state">${taken ? "已打卡" : off ? "已停用" : "待打卡"}</span></div>
          <div class="med-sub">${p.doseText ? esc(p.doseText) : "未填写剂量说明"}${p.timing ? " · " + esc(p.timing) : ""}</div>
          ${p.note ? `<div class="med-note">${esc(p.note)}</div>` : ""}
        </div>
        <button class="med-edit" type="button" data-action="open-med-plan-form" data-id="${p.id}" aria-label="编辑${esc(p.title)}">${icon("edit")}</button>
      </div>`;
    }).join("");

    return {
      kicker: `${stageName} · 吃与药`,
      title: "营养与用药",
      subtitle: "吃进去的、喝下的、在补的，记在同一页",
      full: true,
      body: `${JS.views.photoBand(state, "nutrition", "好好吃饭", "也好好被照顾", false)}
        <div class="summary-strip meal-summary">
          <div class="summary-cell"><span>已记餐次</span><strong>${summary.count}<small>/4 餐</small></strong></div>
          <div class="summary-cell"><span>估算热量</span><strong>${summary.kcal}<small>千卡</small></strong></div>
          <div class="summary-cell"><span>蛋白质</span><strong>${summary.protein}<small>克</small></strong></div>
        </div>

        <section class="sheet-section" style="margin-top:16px">
          <div class="sheet-section-head"><div><h3>今天的饮食</h3><p>点一餐记录或修改；常吃的点一下就进，不用打字。</p></div></div>
          <div class="meal-book">${mealRows}</div>
          ${nextMeal
            ? `<button class="btn btn--full meal-cta" type="button" data-action="open-meal" data-meal="${nextMeal.key}">＋ 记${nextMeal.label}：点选常吃的，自动算热量</button>`
            : `<p class="sheet-hint" style="margin-top:8px">四餐都记好了；点上面任意一餐可以修改。</p>`}
          <div class="water-compact">
            <div><strong>今天喝了多少水</strong><span>每杯约 200ml，少量多次</span></div>
            <div class="stepper"><button type="button" data-action="water-step" data-water-step="-1" aria-label="减少一杯">−</button><input type="hidden" id="waterInput" value="${Number(log.water) || 0}"><strong id="waterDisplay">${Number(log.water) || 0}</strong><span>杯</span><button type="button" data-action="water-step" data-water-step="1" aria-label="增加一杯">＋</button></div>
          </div>
        </section>

        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>用药 / 补充剂提醒</h3><p>${med.total ? `今日已打卡 ${med.taken}/${med.total}` : "还没有设置提醒"}</p></div><button class="btn btn--soft btn--xs" type="button" data-action="open-med-plan-form">＋ 添加</button></div>
          ${plans.length ? `<div class="med-list">${medRows}</div>` : `<div class="card card--soft"><p class="sheet-hint">把医生开给你的药或补充剂填进来，按时间提醒自己打卡；不提供剂量或用药建议。</p></div>`}
          <p class="form-note" style="margin-top:8px">只按你填写的内容提醒，不判断能不能吃、不提供剂量、停药或换药建议；新增或调整前请先咨询产检医生或药师。</p>
        </section>

        <section class="sheet-section">
          <div class="tip-card">${icon("leaf")}<p><b>吃得均衡比“大补”重要。</b> 每餐尽量有主食、优质蛋白和蔬菜，少量多餐；热量与蛋白质是常见份量的粗略估算，只用来回看，不需要精确计算。叶酸、铁、钙等补剂按产检医生或营养门诊建议，不自行叠加。</p></div>
        </section>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function mealSheet(state, ui) {
    const meal = ui.mealMeal || "breakfast";
    const meta = MEAL_META.find((m) => m.key === meal) || MEAL_META[0];
    const foods = JS.mealFoods || [];
    const picked = ui.mealItems || {};
    const cats = ["主食", "蛋白", "蔬果", "加餐"];
    const chosen = foods.filter((f) => Number(picked[f.id]) > 0).map((f) => Object.assign({}, f, { qty: Number(picked[f.id]) || 0 }));
    const totalKcal = chosen.reduce((a, f) => a + f.kcal * f.qty, 0);
    const totalProtein = Number(chosen.reduce((a, f) => a + Number(f.protein || 0) * f.qty, 0).toFixed(1));
    const groups = cats.map((cat) => `<div class="food-group">
        <div class="food-cat">${cat}</div>
        <div class="food-grid">${foods.filter((f) => f.cat === cat).map((f) => {
          const q = Number(picked[f.id]) || 0;
          return `<div class="food-item ${q ? "is-on" : ""}">
            <button class="food-main" type="button" data-action="meal-food-toggle" data-id="${f.id}" aria-pressed="${q ? "true" : "false"}"><span>${esc(f.name)}</span><em>${esc(f.portion)} · ${f.kcal} 千卡</em></button>
            ${q ? `<span class="food-qty"><button type="button" data-action="meal-qty" data-id="${f.id}" data-delta="-1" aria-label="减少${esc(f.name)}">−</button><b>${q}</b><button type="button" data-action="meal-qty" data-id="${f.id}" data-delta="1" aria-label="增加${esc(f.name)}">＋</button></span>` : ""}
          </div>`;
        }).join("")}</div>
      </div>`).join("");

    return {
      kicker: `今天的${meta.label}`,
      title: `记${meta.label}`,
      subtitle: "点选常吃的食物，自动合计热量和蛋白质；份量按常见一份估算",
      full: true,
      body: `<div class="meal-total-card">
          <div class="meal-total-top"><span>本餐合计</span><strong>${totalKcal}<small>千卡</small></strong><em>蛋白质约 ${totalProtein} 克</em></div>
          <p class="meal-chosen">${chosen.length ? chosen.map((f) => `${esc(f.name)} ×${f.qty}`).join(" · ") : "还没有选食物，点下面的常吃项"}</p>
        </div>
        <form id="mealForm" class="form" autocomplete="off">
          ${groups}
          <div class="field" style="margin-top:12px"><label for="mealNote">备注（可选）</label><input id="mealNote" name="note" type="text" maxlength="40" value="${esc(ui.mealNote || "")}" placeholder="例如：食堂吃的 / 胃口一般"></div>
        </form>
        <p class="sheet-hint" style="margin-top:10px">热量与蛋白质是常见份量的粗略估算，只帮助回看，不需要精确计算；有特殊饮食医嘱请以医生或营养师方案为准。</p>`,
      footer: `${ui.mealEditId
        ? `<button class="btn btn--ghost" type="button" data-action="delete-meal" data-id="${esc(ui.mealEditId)}">删除</button>`
        : `<button class="btn btn--ghost" type="button" data-action="close-meal">返回</button>`}<button class="btn" type="submit" form="mealForm">保存${meta.label}</button>`,
    };
  }

  function medPlanForm(state, plan) {
    const isEdit = !!plan;
    const p = plan || { stage: state.stage, title: "", doseText: "", time: "08:00", timing: "", enabled: true, note: "" };
    const stageName = p.stage === "pregnancy" ? "孕期" : "产后";
    return {
      kicker: "用药 / 补充剂提醒",
      title: isEdit ? "编辑提醒" : "添加提醒",
      subtitle: `${stageName}计划 · 只按你填写的内容提醒`,
      body: `<form id="medPlanForm" data-id="${isEdit ? p.id : ""}" data-stage="${esc(p.stage || state.stage)}" class="form" autocomplete="off">
          <div class="card card--soft" style="border-radius:16px">${icon("info")}<p class="form-note" style="margin-top:6px"><b style="color:var(--ink)">先填写医生或药师给你的方案。</b> 本应用只负责按时提醒和打卡，不提供剂量、停药或换药建议，也不会替你判断该不该吃。</p></div>
          <div class="field"><label for="medTitle">名称</label><input id="medTitle" name="title" type="text" maxlength="20" value="${esc(p.title || "")}" placeholder="例如：叶酸 / 钙片（按医嘱）" required></div>
          <div class="field-row"><div class="field"><label for="medTime">提醒时间</label><input id="medTime" name="time" type="time" value="${esc(p.time || "08:00")}" required></div><div class="field"><label for="medTiming">与进餐关系（可选）</label><input id="medTiming" name="timing" type="text" maxlength="12" value="${esc(p.timing || "")}" placeholder="例如：早餐后 / 睡前"></div></div>
          <div class="field"><label for="medDose">剂量说明（照医生嘱咐写，可选）</label><input id="medDose" name="doseText" type="text" maxlength="30" value="${esc(p.doseText || "")}" placeholder="例如：按医生嘱咐的剂量"></div>
          <div class="field"><label for="medNote">备注（可选）</label><textarea id="medNote" name="note" maxlength="120" placeholder="例如：如医生已开具；复诊时确认是否继续">${esc(p.note || "")}</textarea></div>
          <label class="switch-row" style="padding:10px 0;border-top:0"><span class="switch-copy"><strong>启用这条提醒</strong><span>停用后保留记录，但不再出现在今日待打卡里</span></span><span class="switch"><input type="checkbox" name="enabled" ${p.enabled !== false ? "checked" : ""}><i></i></span></label>
          ${isEdit ? `<button class="btn btn--text btn--danger btn--full" type="button" data-action="delete-med-plan" data-id="${p.id}">${icon("trash")} 删除这条提醒</button>` : ""}
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="open-nutrition">返回</button><button class="btn" type="submit" form="medPlanForm">保存提醒</button>`,
    };
  }

  /* =========================================================
     症状记录
     ========================================================= */
  const SYMPTOM_OPTIONS = ["恶心/呕吐", "头晕/头痛", "腹痛/发紧", "水肿", "腰背痛", "见红/出血", "尿频/漏尿", "失眠", "便秘", "其他"];

  function symptomsSheet(state, ui) {
    if (ui.viewRole !== "mom" && ui.viewRole !== "dad") return lockSheet("症状记录", "孕期不适症状仅家庭成员（爸爸 / 妈妈）可以查看和记录。");
    const now = new Date();
    const list = S.getSymptoms();
    const recent7 = list.filter((s) => U.diffDays(now, U.toDate(s.date)) <= 6).length;
    const rows = list.slice(0, 12).map((s) => {
      const tone = s.severity === "重" ? "danger" : s.severity === "中" ? "warn" : "blue";
      return `<div class="symptom-row">
        <span class="row-icon tone-${tone}">${icon("activity")}</span>
        <div class="row-main"><div class="row-title">${esc(s.symptom)} ${pill(s.severity, tone)}</div><div class="row-sub">${esc(U.relativeDay(s.date, now))} ${esc(U.formatTime(s.at))}${s.note ? " · " + esc(s.note) : ""}</div></div>
        <button class="med-edit" type="button" data-action="delete-symptom" data-id="${s.id}" aria-label="删除这条症状记录">${icon("trash")}</button>
      </div>`;
    }).join("");

    return {
      kicker: "孕期健康",
      title: "症状记录",
      subtitle: "只记录事实，帮你复诊时说清楚；不判断原因，也不替代就医",
      full: true,
      body: `<div class="alert-card alert-card--danger">${icon("alert")}<div><strong>这些情况请直接联系产检医院 / 急诊，不要只在家观察</strong><p>阴道出血多于月经量；持续剧烈腹痛；剧烈头痛、视物模糊；胸闷气短；胎动明显减少或消失；破水（尤其羊水有异味或发绿）。紧急情况拨打 120。</p></div></div>
        <div class="summary-strip" style="margin-top:12px"><div class="summary-cell"><span>近 7 天</span><strong>${recent7}<small>条</small></strong></div><div class="summary-cell"><span>累计记录</span><strong>${list.length}<small>条</small></strong></div><div class="summary-cell"><span>最近一次</span><strong class="is-text">${list[0] ? esc(list[0].symptom) : "—"}</strong></div></div>
        <form id="symptomForm" class="card form" style="margin-top:12px" autocomplete="off">
          <div class="nutrition-head"><div><h3>记录一次不适</h3><p>选最主要的那个症状就好，不用面面俱到。</p></div></div>
          <div class="field-row"><div class="field"><label for="symDate">日期</label><input id="symDate" name="date" type="date" max="${TODAY()}" value="${TODAY()}" required></div><div class="field"><label for="symTime">时间</label><input id="symTime" name="time" type="time" value="${U.formatTime(now)}" required></div></div>
          <div class="field"><span class="field-label">最主要的不适</span><div class="chip-group">${SYMPTOM_OPTIONS.map((x) => chipRadio("symptom", x, false)).join("")}</div></div>
          <div class="field"><span class="field-label">程度</span><div class="chip-group">${["轻", "中", "重"].map((x) => chipRadio("severity", x, x === "轻")).join("")}</div></div>
          <div class="field"><label for="symNote">补充说明（可选）</label><textarea id="symNote" name="note" maxlength="120" placeholder="持续多久、什么情况下加重或缓解、是否伴随其他不适">${""}</textarea></div>
          <button class="btn btn--full" type="submit">保存症状记录</button>
          <p class="form-note">记录不会自动判断严重程度。如果症状加重、持续不缓解或你直觉不对劲，请及时联系产检医院。</p>
        </form>
        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>最近症状</h3><p>复诊时可以直接给医生看</p></div><span class="count-chip">${list.length} 条</span></div>
          ${rows ? `<div class="symptom-list">${rows}</div>` : `<div class="card card--soft"><p class="sheet-hint">还没有症状记录。有不适时记一笔，比复诊时硬回想更清楚。</p></div>`}
          ${list.length > 12 ? `<p class="sheet-hint" style="margin-top:8px">仅显示最近 12 条。</p>` : ""}
        </section>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     孕期心情与情绪支持（爸爸/祖辈只看共享摘要）
     ========================================================= */
  const MOOD_OPTIONS = ["平稳", "开心", "疲惫", "低落", "焦虑", "易怒"];

  function moodTone(mood) {
    if (mood === "开心") return "primary";
    if (mood === "平稳") return "blue";
    if (mood === "疲惫") return "warn";
    return "accent";
  }

  function prenatalMoodBody(state, ui) {
    const now = new Date();
    const today = S.getPrenatalMood(now);
    const canHealth = ui.viewRole === "mom" || ui.viewRole === "dad";
    const allLogs = state.prenatalMoods.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const visibleLogs = (canHealth ? allLogs : allLogs.filter((l) => l.shared)).slice(0, 6);
    const support = S.getSupportText(now);

    let main = "";
    if (canHealth) {
      const l = today || { mood: "平稳", sleepHours: 7, note: "", shared: false };
      main = `<form id="prenatalMoodForm" class="card form mood-form" autocomplete="off">
          <div class="nutrition-head"><div><h3>今天的心情</h3><p>30 秒记一下，不用写得很完整。</p></div>${pill(today ? "今日已记录 · 可修改" : "今日未记录", today ? "primary" : "warn")}</div>
          <div class="field"><span class="field-label">此刻最接近哪种感受</span><div class="chip-group">${MOOD_OPTIONS.map((m) => chipRadio("mood", m, l.mood === m)).join("")}</div></div>
          <div class="field"><label for="pmSleep">昨晚睡了多久（小时）</label><div class="input-suffix"><input id="pmSleep" name="sleepHours" type="number" min="0" max="24" step="0.5" value="${Number(l.sleepHours) || 7}" inputmode="decimal"><span>小时</span></div></div>
          <div class="field"><label for="pmNote">想记点什么（可选）</label><textarea id="pmNote" name="note" maxlength="120" placeholder="例如：今天有点累，但产检结果还不错">${esc(l.note || "")}</textarea></div>
          <button class="btn btn--full" type="submit">保存今日心情</button>
          <p class="form-note">记录仅家庭成员（爸爸 / 妈妈）可见；这不是心理诊断或评分。若低落、焦虑、失眠或易怒持续两周以上，或出现伤害自己/宝宝的想法，请告诉家人并联系产科、心理/精神科专业人员；紧急情况拨打 120。</p>
        </form>`;
    } else {
      main = today && today.shared
        ? `<div class="shared-mood-card"><div class="handoff-mini-top"><h3>${icon("eye")} 今日心情摘要</h3>${pill("只读摘要", "blue")}</div><div class="visit-meta">${pill("情绪：" + today.mood, moodTone(today.mood))}${pill("睡眠：" + today.sleepHours + " 小时", "warn")}</div>${today.note ? `<div class="visit-note">${esc(today.note)}</div>` : ""}<p class="sheet-hint" style="margin-top:8px">当前为祖辈只读身份，仅显示共享摘要；明细仅家庭成员可见。</p></div>`
        : `<div class="privacy-lock-card privacy-lock-card--slim"><span class="privacy-lock-icon">${icon("lock")}</span><h3>今天还没有可查看的摘要</h3><p>当前为祖辈只读身份；心情记录仅家庭成员（爸爸 / 妈妈）可见。</p></div>`;
    }

    const historyRows = visibleLogs.map((l) => `<div class="row-card">
        <span class="row-icon tone-${moodTone(l.mood)}">${icon("heart")}</span>
        <div class="row-main"><div class="row-title">${pill(l.mood, moodTone(l.mood))} <span class="mood-sleep">睡眠 ${l.sleepHours} 小时</span></div><div class="row-sub">${esc(U.relativeDay(l.date, now))}${l.note ? " · " + esc(l.note) : ""}${canHealth ? "" : " · 已共享"}</div></div>
      </div>`).join("");

    return `<div class="mood-module">
      ${main}
      <div class="support-card" style="margin-top:12px"><h3>${icon("sparkles")} 支持提示</h3><p>${esc(support)}</p>${ui.viewRole !== "viewer" ? `<button class="btn btn--sm btn--ghost" type="button" data-action="copy-support">复制支持提示</button>` : ""}</div>
      <button class="tool-row" type="button" data-action="open-breathing"><span class="menu-icon tone-blue">${icon("wind")}</span><span class="menu-main"><span class="menu-title">跟着呼吸 1 分钟</span><span class="menu-sub">情绪紧绷时，先把自己稳住；不替代专业帮助</span></span><span class="menu-arrow">${icon("chevron-right")}</span></button>
      <section class="section" style="margin-top:18px">
        <div class="section-head"><div><h2>${canHealth ? "最近心情" : "已共享的心情"}</h2><p>${canHealth ? "爸爸和妈妈都能查看，记录仅家庭成员可见。" : "只显示已共享给祖辈的摘要。"}</p></div></div>
        ${historyRows ? `<div class="list-plain">${historyRows}</div>` : `<div class="card card--soft"><p class="sheet-hint">${canHealth ? "还没有心情记录。" : "还没有可查看的共享心情记录。"}</p></div>`}
      </section>
      <div class="alert-card alert-card--warn" style="margin-top:12px">${icon("heart")}<div><strong>什么时候要求助</strong><p>情绪低落、焦虑、失眠或易怒持续两周以上，或影响到照顾自己和宝宝，建议联系产科、心理科或精神科专业人员评估。若出现伤害自己或宝宝的想法，不要独处，立即告诉家人并拨打 120 或前往急诊。</p></div></div>
      <div class="scope-note"><b>说明：</b>心情记录仅家庭成员（爸爸 / 妈妈）可见，祖辈只读摘要；所有内容不做诊断或评分。</div>
    </div>`;
  }

  function moodSheet(state, ui) {
    return {
      kicker: "孕期心情",
      title: "今天的心情，也值得被接住",
      subtitle: "只记录，不评分；需要时把支持说出来",
      full: true,
      body: prenatalMoodBody(state, ui),
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     呼吸练习（约 1 分钟）
     ========================================================= */
  function breathingSheet() {
    return {
      kicker: "情绪支持",
      title: "跟着呼吸，慢下来 1 分钟",
      subtitle: "吸气 4 秒 · 呼气 6 秒，跟着圆圈就好",
      body: `<div class="breath-stage">
          <div class="breath-orb" id="breathOrb" aria-hidden="true"><span id="breathPhase">准备好了吗</span></div>
          <div class="breath-count" id="breathCount" aria-live="polite">约 1 分钟 · 6 轮呼吸</div>
          <button class="btn btn--full" type="button" id="breathBtn" data-action="toggle-breath">开始 1 分钟呼吸</button>
        </div>
        <div class="tip-card" style="margin-top:12px">${icon("info")}<p><b>不用勉强跟完。</b> 如果中途头晕、胸闷或不舒服，就停下来自然呼吸。坐稳或靠住，肩膀放松，呼气可以比吸气慢一点。</p></div>
        <section class="sheet-section">
          <div class="sheet-section-title">如果现在很乱，可以先做一件小事</div>
          <div class="list-plain">
            <div class="row-card"><span class="row-icon tone-blue">${icon("droplet")}</span><div class="row-main"><div class="row-title">去倒一杯温水，慢慢喝完</div><div class="row-sub">把注意力放在水温和吞咽的感觉上</div></div></div>
            <div class="row-card"><span class="row-icon tone-accent">${icon("phone")}</span><div class="row-main"><div class="row-title">给一个信任的人发一句：“我现在有点撑不住”</div><div class="row-sub">不用组织语言，先让一个人知道</div></div></div>
            <div class="row-card"><span class="row-icon tone-primary">${icon("shield")}</span><div class="row-main"><div class="row-title">先把宝宝安全放回婴儿床</div><div class="row-sub">需要离开几分钟时，把宝宝仰卧放好；不要带着情绪摇晃宝宝</div></div></div>
          </div>
        </section>
        <div class="alert-card alert-card--warn" style="margin-top:12px">${icon("heart")}<div><strong>情绪困扰持续时，请联系专业人员</strong><p>低落、焦虑、失眠或易怒持续两周以上，或影响到照顾自己和宝宝，请联系产科、心理/精神科专业人员。若出现伤害自己或宝宝的想法，不要独处，立即告诉家人并拨打 120 或前往急诊。</p></div></div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     成长曲线
     ========================================================= */
  const GROWTH_METRICS = {
    weight: { key: "weight", field: "weightKg", label: "体重", unit: "kg", step: 0.5 },
    length: { key: "length", field: "lengthCm", label: "身长", unit: "cm", step: 1 },
    head: { key: "head", field: "headCm", label: "头围", unit: "cm", step: 1 },
  };

  function fmtGrowth(value, digits) {
    if (value == null || value === "") return "—";
    return Number(value).toFixed(digits == null ? 1 : digits);
  }

  function growthChartSVG(state, metricKey) {
    const cfg = GROWTH_METRICS[metricKey] || GROWTH_METRICS.weight;
    const raw = S.getGrowths().slice().reverse().map((g) => ({ date: g.date, value: g[cfg.field] })).filter((p) => p.value != null);
    if (!raw.length) return `<div class="chart-empty"><span class="empty-icon">${icon("chart")}</span><p>还没有${cfg.label}记录，记一次就能看到趋势。</p></div>`;
    const W = 320, H = 190, padL = 42, padR = 16, padT = 24, padB = 30;
    const vals = raw.map((p) => p.value);
    let min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (max - min < cfg.step) { const mid = (max + min) / 2; min = mid - cfg.step * 1.5; max = mid + cfg.step * 1.5; }
    else { const span = max - min; min -= span * 0.22; max += span * 0.22; }
    if (min < 0) min = 0;
    const yOf = (v) => padT + (max - v) / (max - min) * (H - padT - padB);
    const xOf = (i) => raw.length === 1 ? (padL + (W - padL - padR) / 2) : padL + i * (W - padL - padR) / (raw.length - 1);

    let grid = "";
    for (let i = 0; i < 4; i++) {
      const v = max - i * (max - min) / 3;
      const y = yOf(v);
      grid += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-width="1" stroke-dasharray="${i === 3 ? "0" : "3 4"}"/><text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--muted)">${v.toFixed(1)}</text>`;
    }
    const pts = raw.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.value).toFixed(1)}`).join(" ");
    let shape = raw.length > 1 ? `<polyline points="${pts}" fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : "";
    const midIdx = Math.floor((raw.length - 1) / 2);
    const dots = raw.map((p, i) => {
      const x = xOf(i), y = yOf(p.value);
      const showLabel = raw.length <= 6 || i === 0 || i === raw.length - 1 || i === midIdx;
      const anchor = raw.length === 1 ? "middle" : i === 0 ? "start" : i === raw.length - 1 ? "end" : "middle";
      const [yy, mm, dd] = p.date.split("-");
      const dateLabel = showLabel ? `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" font-size="9" fill="var(--muted)">${Number(mm)}/${Number(dd)}</text>` : "";
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.8" fill="var(--primary)" stroke="var(--surface)" stroke-width="1.6"/>${showLabel ? `<text x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--ink-soft)">${fmtGrowth(p.value)}</text>` : ""}${dateLabel}`;
    }).join("");
    return `<svg class="growth-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${cfg.label}趋势图，共 ${raw.length} 次测量"><text x="${padL}" y="11" font-size="9.5" fill="var(--muted)">${cfg.label}（${cfg.unit}）</text>${grid}${shape}${dots}</svg>`;
  }

  function growthSheet(state, ui) {
    const now = new Date();
    const list = S.getGrowths();
    const latest = list[0] || null;
    const metric = GROWTH_METRICS[ui.growthMetric] ? ui.growthMetric : "weight";
    const cfg = GROWTH_METRICS[metric];
    const canEdit = ui.viewRole !== "viewer";
    const rows = list.map((g) => `<div class="growth-row">
        <div class="growth-row-top"><div><strong>${esc(U.formatMDWeek(g.date))}</strong><span>第 ${g.ageDays} 天</span></div><button class="med-edit" type="button" data-action="delete-growth" data-id="${g.id}" aria-label="删除这天的测量记录">${icon("trash")}</button></div>
        <div class="visit-meta">${pill("体重 " + fmtGrowth(g.weightKg) + " kg", "primary")}${pill("身长 " + fmtGrowth(g.lengthCm) + " cm", "blue")}${pill("头围 " + fmtGrowth(g.headCm) + " cm", "accent")}</div>
        ${g.note ? `<div class="visit-note">${esc(g.note)}</div>` : ""}
      </div>`).join("");
    const tabs = Object.keys(GROWTH_METRICS).map((k) => `<button class="mini-tab ${metric === k ? "is-active" : ""}" type="button" data-action="set-growth-metric" data-metric="${k}">${GROWTH_METRICS[k].label}</button>`).join("");

    return {
      kicker: "宝宝成长",
      title: "成长曲线",
      subtitle: `${state.profile.babyName} · 只展示自己的测量趋势，不判断是否达标`,
      full: true,
      body: `<div class="summary-strip">
          <div class="summary-cell"><span>最近体重</span><strong>${fmtGrowth(latest && latest.weightKg)}<small>kg</small></strong></div>
          <div class="summary-cell"><span>最近身长</span><strong>${fmtGrowth(latest && latest.lengthCm)}<small>cm</small></strong></div>
          <div class="summary-cell"><span>最近头围</span><strong>${fmtGrowth(latest && latest.headCm)}<small>cm</small></strong></div>
        </div>
        <div class="chart-card" style="margin-top:12px">
          <div class="chart-head"><h3>${cfg.label}趋势</h3><span>${list.length ? `共 ${list.length} 次测量` : "暂无记录"}</span></div>
          <div class="mini-tabs" role="tablist" aria-label="选择成长指标">${tabs}</div>
          ${growthChartSVG(state, metric)}
        </div>
        <p class="form-note" style="margin-top:8px">尽量在同一时间、用同一台设备测量，减少误差。早产儿或低出生体重儿的评估需结合矫正月龄，由儿保医生判断。</p>
        ${canEdit ? `<button class="btn btn--full" type="button" style="margin-top:12px" data-action="open-growth-form">＋ 记录一次测量</button>` : ""}
        <section class="sheet-section">
          <div class="sheet-section-head"><div><h3>测量记录</h3><p>同一天重复保存会更新当天记录</p></div></div>
          ${rows || `<div class="card card--soft"><p class="sheet-hint">还没有测量记录。宝宝出生时的体重、身长、头围可以从出院记录里找出来填进去。</p></div>`}
        </section>
        <div class="scope-note"><b>说明：</b>本页只记录和展示宝宝自己的测量趋势，不做生长百分位判断，也不替代儿保体检。如对生长发育有疑问，请咨询儿保医生。</div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function growthFormSheet(state) {
    const today = TODAY();
    const birth = state.profile.babyBirthDate || today;
    return {
      kicker: "宝宝成长",
      title: "记录一次测量",
      subtitle: "体重、身长、头围至少填一项",
      body: `<form id="growthForm" class="form" autocomplete="off">
          <div class="field"><label for="grDate">测量日期</label><input id="grDate" name="date" type="date" min="${esc(birth)}" max="${today}" value="${today}" required></div>
          <div class="field-row field-row--3"><div class="field"><label for="grWeight">体重</label><div class="input-suffix"><input id="grWeight" name="weightKg" type="number" min="1.5" max="20" step="0.01" inputmode="decimal" placeholder="例如 3.82"><span>kg</span></div></div><div class="field"><label for="grLength">身长</label><div class="input-suffix"><input id="grLength" name="lengthCm" type="number" min="30" max="90" step="0.1" inputmode="decimal" placeholder="例如 52.8"><span>cm</span></div></div><div class="field"><label for="grHead">头围</label><div class="input-suffix"><input id="grHead" name="headCm" type="number" min="20" max="55" step="0.1" inputmode="decimal" placeholder="例如 36.2"><span>cm</span></div></div></div>
          <div class="field"><label for="grNote">备注（可选）</label><input id="grNote" name="note" type="text" maxlength="80" placeholder="例如：儿保门诊测量 / 家中同一台秤"></div>
          <div class="tip-card">${icon("info")}<p><b>怎么量更准：</b>尽量在同一时间、用同一台设备测量；宝宝哭闹或刚吃完奶时先不勉强。记录只做趋势参考，是否达标请交给儿保医生判断。</p></div>
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="open-growth">返回</button><button class="btn" type="submit" form="growthForm">保存测量</button>`,
    };
  }

  function milestonesSheet(state, ui) {
    const canEdit = ui.viewRole !== "viewer";
    const list = state.milestones || [];
    const stats = S.getMilestoneStats();
    const periods = [];
    list.forEach((m) => { if (!periods.includes(m.period)) periods.push(m.period); });
    const body = periods.map((p) => {
      const items = list.filter((m) => m.period === p).map((m) => `<div class="milestone-row ${m.done ? "is-done" : ""}">
          <button class="check ${m.done ? "is-done" : ""}" type="button" data-action="toggle-milestone" data-id="${m.id}" aria-label="${m.done ? "取消记录" : "标记已观察到"}：${esc(m.title)}" ${canEdit ? "" : "disabled"}>${icon("check")}</button>
          <div class="milestone-main"><div class="milestone-title">${esc(m.title)}</div><div class="milestone-sub">${m.done ? `已观察到 · ${esc(U.formatMD(m.doneAt))}` : "看到时点一下；没有早晚之分"}</div></div>
        </div>`).join("");
      return `<div class="sheet-section"><div class="sheet-section-title"><span>${esc(p)}</span></div><div class="card" style="padding:2px 14px">${items}</div></div>`;
    }).join("");
    return {
      kicker: "宝宝成长",
      title: "成长里程碑",
      subtitle: "帮助回忆和记录，不是发育筛查，也不拿别人家宝宝比较",
      full: true,
      body: `<div class="progress-line-card"><div class="handoff-mini-top"><div><span class="eyebrow">已观察到</span><h3 style="font-size:22px;margin-top:1px"><strong style="font-family:var(--font-num)">${stats.done}</strong> / ${stats.total} 项</h3></div>${pill("记录回忆", "primary")}</div><div class="progress-row" style="margin-top:10px"><div class="bar"><i style="width:${stats.total ? Math.round((stats.done / stats.total) * 100) : 0}%"></i></div><span>${stats.total ? Math.round((stats.done / stats.total) * 100) : 0}%</span></div></div>
        <div class="tip-card" style="margin-top:10px">${icon("info")}<p><b>每个宝宝节奏不同。</b> 这份清单只覆盖 0–3 个月常见的可观察行为，早晚差异很常见；如果对宝宝抬头、追视、吃奶或反应有疑问，请在儿保时直接问医生，不用靠清单自己下结论。</p></div>
        ${body}
        <div class="scope-note"><b>说明：</b>勾选只代表“我看到过”，日期是第一次记录到的日期；取消勾选即可撤销。早产儿的发展节奏需结合矫正月龄，由儿保医生评估。</div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     疫苗与体检
     ========================================================= */
  function vaccineRow(v, now, mode) {
    const iconName = v.kind === "vaccine" ? "shield" : "calendar";
    const baseTone = v.kind === "vaccine" ? "primary" : "blue";
    if (mode === "preview") {
      return `<div class="vac-row">
        <span class="row-icon tone-${baseTone}">${icon(iconName)}</span>
        <div class="row-main">
          <div class="row-title">${esc(v.title)} ${pill(v.planLabel || U.formatMD(v.due), baseTone)}</div>
          <div class="row-sub">${esc(v.place)}<br>${esc(v.note || "")}</div>
        </div>
      </div>`;
    }
    const d = U.daysUntil(v.due, now);
    const tone = v.done ? "primary" : d < 0 ? "warn" : d <= 7 ? "accent" : "blue";
    const timePill = v.done ? pill("已完成", "primary") : pill(d < 0 ? `已过 ${-d} 天` : d === 0 ? "今天到期" : `还有 ${d} 天`, tone);
    let right = "";
    if (v.done) right = `<button class="btn btn--ghost btn--xs row-action" type="button" data-action="undo-vaccine" data-id="${v.id}">撤销</button>`;
    else right = `<div class="vac-actions"><button class="btn btn--soft btn--xs" type="button" data-action="mark-vaccine" data-id="${v.id}">完成</button><button class="med-edit" type="button" data-action="open-vaccine-form" data-id="${v.id}" aria-label="编辑${esc(v.title)}">${icon("edit")}</button></div>`;
    return `<div class="vac-row ${v.done ? "is-done" : ""}">
      <span class="row-icon tone-${baseTone}">${icon(iconName)}</span>
      <div class="row-main">
        <div class="row-title">${esc(v.title)} ${timePill}</div>
        <div class="row-sub">${v.planLabel ? esc(v.planLabel) + " · " : ""}${esc(U.formatMDWeek(v.due))} · ${esc(v.place)}<br>${esc(v.note || "")}${v.done && v.doneAt ? ` · 完成于 ${esc(String(v.doneAt).slice(0, 10))}` : ""}</div>
      </div>${right}
    </div>`;
  }

  function vaccinesSheet(state, ui) {
    const now = new Date();
    const isPreg = state.stage === "pregnancy";
    const viewRole = ui.viewRole || "dad";
    const canEdit = viewRole !== "viewer";
    const all = state.vaccines.slice().sort((a, b) => (a.due > b.due ? 1 : -1));
    if (isPreg) {
      return {
        kicker: "疫苗与体检",
        title: "宝宝出生后的时间表（预览）",
        subtitle: "按常见 0–3 月龄程序示例；实际以接种门诊预约和接种本为准",
        full: true,
        body: `<div class="alert-card alert-card--blue">${icon("info")}<div><strong>当前还在孕期，这里是预览</strong><p>宝宝出生并记录出生日期后，会自动按实际生日生成时间表，你可以再按接种门诊的预约修改或添加。</p></div></div>
          <div class="vac-list" style="margin-top:12px">${all.map((v) => vaccineRow(v, now, "preview")).join("")}</div>
          <div class="scope-note"><b>说明：</b>不同省份和接种门诊的疫苗种类、程序可能不同（如脊灰减毒/灭活、五联、自费疫苗等）；本页只做记录提醒，不判断能不能接种。具体以接种门诊和接种本为准。</div>`,
        footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
      };
    }
    const pending = all.filter((v) => !v.done);
    const doneCount = all.length - pending.length;
    const next = pending[0] || null;
    const filter = ["upcoming", "all", "done"].includes(ui.vaccineFilter) ? ui.vaccineFilter : "upcoming";
    const shown = all.filter((v) => filter === "all" ? true : filter === "done" ? v.done : !v.done);
    const nextDays = next ? U.daysUntil(next.due, now) : null;
    const nextTone = nextDays == null ? "blue" : nextDays < 0 ? "warn" : nextDays <= 7 ? "accent" : "blue";
    const nextLine = next
      ? `<div class="alert-card alert-card--${nextDays <= 7 ? "warn" : "blue"}">${icon(next.kind === "vaccine" ? "shield" : "calendar")}<div><strong>下一项：${esc(next.title)} · ${nextDays < 0 ? `已过 ${-nextDays} 天` : nextDays === 0 ? "就是今天" : `还有 ${nextDays} 天`}</strong><p>${esc(U.formatMDWeek(next.due))} · ${esc(next.place)}。${esc(next.note || "")}</p></div></div>`
      : `<div class="alert-card alert-card--good">${icon("check")}<div><strong>当前计划都已记录完成</strong><p>后续疫苗和儿保体检请按接种门诊 / 儿保门诊安排，可随时点下方按钮继续添加。</p></div></div>`;

    return {
      kicker: "疫苗与体检",
      title: "下一针，下一次体检",
      subtitle: "只做提醒和记录；不判断能否接种，不替代接种门诊和儿保",
      full: true,
      body: `<div class="summary-strip">
          <div class="summary-cell"><span>计划总数</span><strong>${all.length}<small>项</small></strong></div>
          <div class="summary-cell"><span>已完成</span><strong>${doneCount}<small>项</small></strong></div>
          <div class="summary-cell"><span>待办</span><strong>${pending.length}<small>项</small></strong></div>
        </div>
        <div style="margin-top:12px">${nextLine}</div>
        <div class="mini-tabs" role="tablist" aria-label="筛选疫苗体检计划" style="margin-top:12px">
          <button class="mini-tab ${filter === "upcoming" ? "is-active" : ""}" type="button" data-action="set-vaccine-filter" data-filter="upcoming">待办 ${pending.length}</button>
          <button class="mini-tab ${filter === "all" ? "is-active" : ""}" type="button" data-action="set-vaccine-filter" data-filter="all">全部 ${all.length}</button>
          <button class="mini-tab ${filter === "done" ? "is-active" : ""}" type="button" data-action="set-vaccine-filter" data-filter="done">已完成 ${doneCount}</button>
        </div>
        <div class="vac-list" style="margin-top:10px">${shown.length ? shown.map((v) => vaccineRow(v, now, "full")).join("") : `<div class="card card--soft"><p class="sheet-hint">${filter === "done" ? "还没有完成的项目。" : "没有待办的疫苗或体检计划。"}</p></div>`}</div>
        ${canEdit ? `<button class="btn btn--ghost btn--full btn--sm" type="button" style="margin-top:12px" data-action="open-vaccine-form">＋ 添加疫苗 / 体检计划</button>` : ""}
        <div class="scope-note"><b>说明：</b>默认时间表按常见 0–3 月龄程序示例生成，不同省份和门诊可能不同；具体疫苗种类、预约时间、接种禁忌与体检项目以接种门诊和儿保医生为准。本应用不判断能否接种。</div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  function vaccineFormSheet(state, item) {
    const isEdit = !!item;
    const v = item || { kind: "vaccine", title: "", due: TODAY(), place: "", note: "" };
    return {
      kicker: "疫苗与体检",
      title: isEdit ? "编辑疫苗 / 体检计划" : "添加疫苗 / 体检计划",
      subtitle: "按照接种本或门诊预约填写；不确定的疫苗先问接种门诊",
      body: `<form id="vaccineForm" data-id="${isEdit ? v.id : ""}" class="form" autocomplete="off">
          <div class="field"><span class="field-label">类型</span><div class="chip-group">${chipRadio("kind", "vaccine", v.kind === "vaccine", "疫苗")}${chipRadio("kind", "checkup", v.kind === "checkup", "体检 / 复查")}</div></div>
          <div class="field"><label for="vacTitle">名称</label><input id="vacTitle" name="title" type="text" maxlength="40" value="${esc(v.title || "")}" placeholder="例如：乙肝疫苗 第 3 剂 / 6 月龄儿保" required></div>
          <div class="field-row"><div class="field"><label for="vacDue">日期</label><input id="vacDue" name="due" type="date" value="${esc(v.due || TODAY())}" required></div><div class="field"><label for="vacPlace">地点（可选）</label><input id="vacPlace" name="place" type="text" maxlength="40" value="${esc(v.place || "")}" placeholder="接种门诊 / 儿保门诊"></div></div>
          <div class="field"><label for="vacNote">备注（可选）</label><textarea id="vacNote" name="note" maxlength="120" placeholder="例如：带接种本；接种后按门诊要求留观">${esc(v.note || "")}</textarea></div>
          <div class="tip-card">${icon("info")}<p><b>只做提醒，不判断能不能接种。</b> 如宝宝正在发烧、腹泻或刚用过某些药物，请先咨询接种门诊；如已错过预约时间，也先联系门诊补约。</p></div>
          ${isEdit && !v.done ? `<button class="btn btn--text btn--danger btn--full" type="button" data-action="delete-vaccine" data-id="${v.id}">${icon("trash")} 删除这项计划</button>` : ""}
          ${isEdit && v.done ? `<p class="form-note">已完成的项目会保留在时间线中；如误点“完成”，请在列表中先撤销完成再编辑。</p>` : ""}
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="open-vaccines">返回</button><button class="btn" type="submit" form="vaccineForm">保存计划</button>`,
    };
  }

  /* =========================================================
     产检预约 & 出生信息
     ========================================================= */
  function appointmentFormSheet(state) {
    const now = new Date();
    const today = U.dateKey(now);
    const defaultDate = U.dateKey(U.addDays(now, 7));
    return {
      kicker: "产检记录",
      title: "添加产检预约",
      subtitle: "只记录已经约好的时间；挂号仍通过医院官方渠道",
      body: `<form id="appointmentForm" class="form" autocomplete="off">
          <div class="field-row"><div class="field"><label for="apptDate">日期</label><input id="apptDate" name="date" type="date" min="${today}" value="${defaultDate}" required></div><div class="field"><label for="apptTime">时间</label><input id="apptTime" name="time" type="time" value="08:30" required></div></div>
          <div class="field"><label for="apptItems">检查项目</label><input id="apptItems" name="items" type="text" maxlength="80" placeholder="例如：胎心监护 · B 超 · 尿常规" required></div>
          <div class="field"><label for="apptHospital">医院 / 科室</label><input id="apptHospital" name="hospital" type="text" maxlength="50" value="${esc(state.profile.hospital || "")}" placeholder="例如：市妇幼保健院 · 产科"></div>
          <div class="tip-card">${icon("info")}<p><b>保存后会做什么：</b> 这张预约会进入“下一次产检”卡片，并自动生成带什么、问什么的前一晚清单；就诊后再用“开始记录”写下医生原话和下次预约。</p></div>
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="appointmentForm">保存预约</button>`,
    };
  }

  function birthSheet() {
    const now = new Date();
    return {
      kicker: "新生儿阶段",
      title: "宝宝出生了",
      subtitle: "记下出生信息，开启照护、交接、成长与疫苗时间表",
      body: `<div class="alert-card alert-card--good">${icon("baby")}<div><strong>保存后会发生什么</strong><p>自动切换到新生儿阶段；按实际出生日期生成 0–3 月龄疫苗 / 体检提醒，开启成长曲线、里程碑和照护交接卡。孕期记录全部保留。</p></div></div>
        <form id="birthForm" class="form" style="margin-top:12px" autocomplete="off">
          <div class="field-row"><div class="field"><label for="birthDate">出生日期</label><input id="birthDate" name="date" type="date" max="${U.dateKey(now)}" value="${U.dateKey(now)}" required></div><div class="field"><label for="birthTime">出生时间</label><input id="birthTime" name="time" type="time" value="${U.formatTime(now)}"></div></div>
          <div class="field"><label for="birthHospital">出生医院</label><input id="birthHospital" name="hospital" type="text" maxlength="40" value="${esc((JS.store.get().profile.hospital || "").split("·")[0].trim())}" placeholder="例如：市妇幼保健院"></div>
          <div class="field"><span class="field-label">分娩方式</span><div class="chip-group">${["顺产", "剖宫产", "其他"].map((x) => chipRadio("delivery", x, x === "顺产")).join("")}</div></div>
          <div class="field-row"><div class="field"><label for="birthWeight">出生体重（可选）</label><div class="input-suffix"><input id="birthWeight" name="weightG" type="number" min="500" max="7000" step="10" inputmode="numeric" placeholder="例如 3300"><span>g</span></div></div><div class="field"><label for="birthHeight">出生身长（可选）</label><div class="input-suffix"><input id="birthHeight" name="heightCm" type="number" min="30" max="65" step="0.1" inputmode="decimal" placeholder="例如 50"><span>cm</span></div></div></div>
          <p class="form-note">只用于家庭记录和提醒，不替代医院出生证明、接种本或医生评估。体重/身长可等拿到出院记录后再补录到“成长曲线”。</p>
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="birthForm">保存并开始记录</button>`,
    };
  }

  /* =========================================================
     全部照护记录
     ========================================================= */
  function newbornHistorySheet(state) {
    const now = new Date();
    const list = state.newbornEvents.slice();
    const groups = [];
    const map = new Map();
    list.forEach((e) => {
      const key = String(e.at || "").slice(0, 10);
      if (!map.has(key)) { map.set(key, []); groups.push(key); }
      map.get(key).push(e);
    });
    const body = groups.length ? groups.map((day) => `<div class="sheet-section"><div class="sheet-section-title"><span>${esc(U.formatMDWeek(day))}</span><span>${map.get(day).length} 条</span></div><div class="list-plain">${map.get(day).map((e) => V.eventRow(e, now)).join("")}</div></div>`).join("") : `<div class="empty"><span class="empty-icon">${icon("baby")}</span><h3>还没有照护记录</h3><p>喂养、睡眠、尿布、体温、交接和接种记录都会按日期留在这里。</p></div>`;
    return {
      kicker: "宝宝照护",
      title: "全部照护记录",
      subtitle: `共 ${list.length} 条 · 按日期从近到远`,
      full: true,
      body,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     提醒中心
     ========================================================= */
  function buildNotices(state, viewRole, nowArg) {
    const now = nowArg || new Date();
    const out = [];
    const canHealth = viewRole === "mom" || viewRole === "dad";
    const canAct = viewRole !== "viewer";

    if (state.activeSession) {
      const ms = S.activeElapsedMs(state.activeSession, now);
      out.push({ icon: "activity", tone: "primary", title: "胎动记录还没结束", text: `已记录 ${state.activeSession.count} 次 · 计时 ${U.formatClock(ms)}${state.activeSession.running ? "" : " · 已暂停"}`, action: canAct ? "start-flow" : "", label: "继续记录" });
    }

    if (state.stage === "pregnancy") {
      const appt = S.getUpcomingAppointments()[0];
      if (appt) {
        const d = U.daysUntil(appt.date, now);
        if (d >= 0 && d <= 2) out.push({ icon: "calendar", tone: "blue", title: `${U.relativeDay(appt.date, now)} ${appt.time} 产检`, text: `${appt.items} · ${appt.hospital}`, action: "open-next-visit", label: "准备包" });
      }
      if (canHealth) {
        const med = S.getMedSummary("pregnancy", now);
        if (med.remaining > 0 && med.nextUntaken) {
          out.push({ icon: "pill", tone: "accent", title: `还有 ${med.remaining} 项用药 / 补充剂待打卡`, text: `下一项 ${med.nextUntaken.time} · ${med.nextUntaken.title}${med.nextUntaken.timing ? "（" + med.nextUntaken.timing + "）" : ""}`, action: "open-nutrition", label: "去打卡" });
        }
        if (!S.getPrenatalMood(now)) {
          out.push({ icon: "heart", tone: "accent", title: "今天还没记心情", text: "30 秒打个卡，不需要写得很完整；记录仅家庭成员可见。", action: "open-mood", label: "去记录" });
        }
        const heavy = S.getSymptoms().find((s) => s.date === U.dateKey(now) && s.severity === "重");
        if (heavy) {
          out.push({ icon: "alert", tone: "danger", title: "今天记录了一次“重”程度的不适", text: `${heavy.symptom}：如持续不缓解，或伴出血、剧烈腹痛、头痛眼花、胸闷等，请及时联系产检医院。`, action: "open-symptoms", label: "查看" });
        }
      }
    } else {
      const pending = state.vaccines.filter((v) => !v.done).slice().sort((a, b) => (a.due > b.due ? 1 : -1));
      const vac = pending[0];
      if (vac) {
        const d = U.daysUntil(vac.due, now);
        if (d <= 7) out.push({ icon: vac.kind === "vaccine" ? "shield" : "calendar", tone: d <= 0 ? "warn" : "blue", title: `${vac.title}${d < 0 ? `（已过 ${-d} 天）` : d === 0 ? "（就是今天）" : `（还有 ${d} 天）`}`, text: `${U.formatMDWeek(vac.due)} · ${vac.place}`, action: "open-vaccines", label: "查看" });
      }
      const nb = S.getNewbornSummary(now);
      if (nb.ongoingSleep) {
        out.push({ icon: "bed", tone: "blue", title: "宝宝正在睡", text: `已睡 ${U.formatDuration(nb.ongoingMinutes)}；醒来记得结束睡眠，交接卡会自动更新。`, action: canAct ? "end-sleep" : "", id: nb.ongoingSleep.id, label: "醒了" });
      } else if (nb.lastFeed) {
        const gap = U.minutesSince(nb.lastFeed.at, now);
        if (gap > 180) out.push({ icon: "utensils", tone: "warn", title: `距上次喂养已 ${U.formatDuration(gap)}`, text: `上次 ${U.formatTime(nb.lastFeed.at)}。如果宝宝状态不对、吃奶明显变差或你拿不准，请联系儿保 / 儿科；这里只做时间提醒。`, action: canAct ? "open-baby-form" : "", kind: "feed", label: "记喂养" });
      }
    }

    if (!out.length) out.push({ icon: "check", tone: "primary", title: "现在没有需要处理的事", text: "有产检、疫苗、交接或照护提醒时，会出现在这里。", action: "", label: "" });
    return out;
  }

  function noticesSheet(state, ui) {
    const items = buildNotices(state, ui.viewRole, new Date());
    const rows = items.map((n) => `<div class="notice-item">
        <span class="row-icon tone-${n.tone}">${icon(n.icon)}</span>
        <div class="row-main"><div class="row-title">${esc(n.title)}</div><div class="row-sub">${esc(n.text)}</div></div>
        ${n.action ? `<button class="btn btn--soft btn--xs row-action" type="button" data-action="${n.action}" ${n.id ? `data-id="${n.id}"` : ""} ${n.kind ? `data-kind="${n.kind}"` : ""}>${esc(n.label)}</button>` : ""}
      </div>`).join("");
    return {
      kicker: "提醒中心",
      title: "现在要留意的事",
      subtitle: "按当前记录自动汇总，只做提醒，不做诊断",
      body: `<div class="notice-list">${rows}</div><p class="sheet-note">这里只显示与当前身份相关的提醒：妈妈的营养、用药、症状和未共享心情不会展示给爸爸或祖辈。</p>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     家庭成员（本地）
     ========================================================= */
  function inviteSheet(state, ui) {
    if (JS.sync && JS.sync.isBound() && JS.views.cloudInviteSheet) return JS.views.cloudInviteSheet(state, ui);
    if (!JS.LOCAL_MODE && ui.viewRole !== "mom") {
      return {
        kicker: "家庭成员",
        title: "仅妈妈可管理",
        body: `<div class="privacy-lock-card"><span class="privacy-lock-icon">${icon("users")}</span><h3>邀请与成员管理由妈妈负责</h3><p>妈妈是家庭数据所有者，可以添加或移除共同照护者、祖辈和临时月嫂。爸爸可以记录和导出，但不能修改成员。</p><p class="sheet-hint">在“我的”切到“妈妈（数据所有者）”体验身份后可管理。</p></div>`,
        footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
      };
    }
    const roleOptions = [
      { key: "co-caregiver", label: "共同照护者" },
      { key: "viewer", label: "祖辈 · 只读" },
      { key: "temporary", label: "月嫂 · 临时" },
    ];
    const familyRows = state.family.map((f) => `<div class="family-row">
        <span class="avatar avatar--sm ${f.tone === "green" ? "avatar--green" : f.tone === "blue" ? "avatar--blue" : ""}">${esc(String(f.name || "?").slice(0, 1))}</span>
        <div class="family-main"><div class="family-name">${esc(f.name)} ${pill(f.role, f.roleKey === "owner" ? "accent" : "primary")}</div><div class="family-detail">${esc(f.detail)}</div></div>
        ${f.roleKey === "owner" ? pill("所有者", "accent") : `<button class="med-edit" type="button" data-action="remove-member" data-id="${f.id}" aria-label="移除${esc(f.name)}">${icon("trash")}</button>`}
      </div>`).join("");
    return {
      kicker: "家庭成员",
      title: "一起分担的名单",
      subtitle: "当前为本地家庭：成员保存在这台设备，用于分工与权限预览",
      body: `<div class="card" style="padding:4px 14px"><div class="family-list">${familyRows}</div></div>
        <form id="memberForm" class="card form" style="margin-top:12px" autocomplete="off">
          <div class="nutrition-head"><div><h3>添加家庭成员</h3><p>真实多设备邀请会在接入服务后启用；现在先在本机建立分工名单。</p></div></div>
          <div class="field"><label for="memberName">称呼</label><input id="memberName" name="name" type="text" maxlength="12" placeholder="例如：外公 / 李阿姨" required></div>
          <div class="field"><span class="field-label">角色</span><div class="chip-group">${roleOptions.map((r) => chipRadio("roleKey", r.key, r.key === "viewer", r.label)).join("")}</div></div>
          <p class="form-note">共同照护者可记录宝宝照护与家庭待办；祖辈只读交接摘要与里程碑；月嫂只做临时照护记录。妈妈作为所有者始终保留全部权限。</p>
          <button class="btn btn--full" type="submit">添加家庭成员</button>
        </form>
        <button class="btn btn--ghost btn--full btn--sm" style="margin-top:10px" type="button" data-action="copy-invite">复制邀请说明</button>
        <p class="sheet-note">本机版本不会发送短信或微信邀请，也不会把数据上传到服务器；多设备加入需等后端联调后开放。</p>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  /* =========================================================
     新建我的家庭（清空演示 / 现有数据）
     ========================================================= */
  function startFreshSheet() {
    const today = TODAY();
    return {
      kicker: "重新开始",
      title: "新建我的家庭",
      subtitle: "创建一份干净的家庭档案，不带上演示数据",
      body: `<div class="alert-card alert-card--warn">${icon("alert")}<div><strong>会清空这台设备上的全部现有记录</strong><p>包括胎动、产检、宝宝照护、成长、疫苗、家庭待办与成员等，无法恢复。建议先关闭本页，在“数据与备份”里导出备份。</p></div></div>
        <form id="startFreshForm" class="form" style="margin-top:12px" autocomplete="off">
          <div class="field-row"><div class="field"><label for="sfMother">妈妈称呼</label><input id="sfMother" name="motherName" type="text" maxlength="12" placeholder="例如：林晓"></div><div class="field"><label for="sfFather">爸爸称呼</label><input id="sfFather" name="fatherName" type="text" maxlength="12" placeholder="例如：周航"></div></div>
          <div class="field"><label for="sfBaby">宝宝小名（可选）</label><input id="sfBaby" name="babyName" type="text" maxlength="12" placeholder="还没想好可以先不填"></div>
          <div class="field"><span class="field-label">现在处于哪个阶段</span><div class="chip-group">${chipRadio("stage", "pregnancy", true, "孕期")}${chipRadio("stage", "newborn", false, "宝宝已出生")}</div></div>
          <p class="form-note" style="margin-top:-6px">选“孕期”填预产期；选“宝宝已出生”填出生日期。必填项只影响对应阶段。</p>
          <div class="field-row"><div class="field"><label for="sfDue">预产期（孕期必填）</label><input id="sfDue" name="dueDate" type="date" value=""></div><div class="field"><label for="sfBirth">出生日期（已出生必填）</label><input id="sfBirth" name="babyBirthDate" type="date" max="${today}" value=""></div></div>
          <div class="field"><label for="sfHospital">产检 / 分娩医院（可选）</label><input id="sfHospital" name="hospital" type="text" maxlength="40" placeholder="例如：市妇幼保健院 · 产科"></div>
          <div class="tip-card">${icon("info")}<p><b>创建后会得到：</b> 干净的家庭档案、产检与月子待产包基础清单、成长里程碑清单、疫苗时间表（已出生时）和空的家庭待办；营养用药、症状、心情、胎动、成长测量等都需要你自己记录。</p></div>
        </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-action="close-sheet">取消</button><button class="btn" type="submit" form="startFreshForm">创建新家庭</button>`,
    };
  }

  /* =========================================================
     宫缩：单点记录（点一下记一次，自动算间隔，强度随时可改）
     ========================================================= */
  function formatGapSec(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s} 秒`;
    const m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return r ? `${m} 分 ${r} 秒` : `${m} 分钟`;
    const h = Math.floor(m / 60), mm = m % 60;
    return mm ? `${h} 小时 ${mm} 分` : `${h} 小时`;
  }

  function contractionGapSec(c, older) {
    if (c && c.intervalSec !== undefined && c.intervalSec !== null && Number.isFinite(Number(c.intervalSec))) return Math.max(0, Number(c.intervalSec));
    if (c && Number(c.intervalMin) > 0) return Number(c.intervalMin) * 60;
    if (c && older) {
      const d = Math.round((U.toDate(c.at).getTime() - U.toDate(older.at).getTime()) / 1000);
      return d >= 0 ? d : null;
    }
    return null;
  }

  function contractionSheet(ui) {
    const u = ui || {};
    const now = new Date();
    const list = S.getContractions();
    const last = list[0] || null;
    const selected = ["轻", "中", "强"].includes(u.contractionIntensity) ? u.contractionIntensity : ((last && last.intensity) || "中");
    const justSaved = !!(u.contractionLastTapId && last && u.contractionLastTapId === last.id);
    const pace = S.getContractionPace(now);
    const liveSec = last ? Math.max(0, Math.round((now.getTime() - U.toDate(last.at).getTime()) / 1000)) : null;

    const liveTop = last
      ? `<div class="contract-since"><span>距上次宫缩</span><strong id="contractionGapLive">${esc(formatGapSec(liveSec))}</strong><p>上次 ${esc(U.relativeDay(last.at, now))} ${esc(U.formatTime(last.at))} · ${esc(last.intensity || "中")}等强度${last.durationSec ? " · 持续 " + esc(formatGapSec(last.durationSec)) : ""}</p></div>`
      : `<div class="contract-since contract-since--first"><strong>第一次记录</strong><span>宫缩来了，点下面按钮</span></div>`;

    const levels = ["轻", "中", "强"].map((lvl) => `<button class="level-btn ${selected === lvl ? "is-active" : ""}" type="button" data-action="set-contraction-intensity" data-intensity="${lvl}" aria-pressed="${selected === lvl}">${lvl}</button>`).join("");

    let paceHtml = "";
    if (pace.hourCount >= 2) {
      const avg = pace.avgGapSec;
      const warn = pace.hourCount >= 3 && avg != null && avg <= 600;
      paceHtml = `<div class="contract-pace ${warn ? "is-warn" : ""}"><b>近 1 小时 ${pace.hourCount} 次${avg != null ? ` · 平均间隔 ${esc(formatGapSec(avg))}` : ""}</b>${warn ? "<span>间隔较密，规律宫缩请及时联系产检医院</span>" : ""}</div>`;
    }

    const rows = list.slice(0, 6).map((c, i) => {
      const older = list[i + 1] || null;
      const gap = contractionGapSec(c, older);
      const gapText = gap == null ? "首次记录" : (i === 0 ? "距上次 " : "间隔 ") + formatGapSec(gap);
      return `<div class="contract-row">
        <span class="contract-time">${esc(U.formatTime(c.at))}</span>
        <span class="contract-lvl contract-lvl--${c.intensity === "强" ? "strong" : c.intensity === "中" ? "mid" : "light"}">${esc(c.intensity || "中")}</span>
        <span class="contract-gap">${esc(gapText)}${c.durationSec ? " · 持续 " + esc(formatGapSec(c.durationSec)) : ""}</span>
      </div>`;
    }).join("");

    return {
      kicker: "宫缩记录",
      title: "记录宫缩",
      subtitle: "点一下记一次，自动算间隔",
      full: true,
      body: `<div id="contractionSheetUi" class="contraction-sheet">
        <div class="contract-live">${liveTop}</div>

        <div class="contract-intensity">
          <span class="contract-intensity-label">这次强度</span>
          <div class="contract-levels" role="group" aria-label="宫缩强度">${levels}</div>
        </div>

        <button class="contraction-tap" id="contractionTapBtn" type="button" data-action="tap-contraction" aria-label="记录一次宫缩">
          <span class="contract-tap-main">记录一次</span>
          <span class="contract-tap-sub">宫缩来了点一下</span>
        </button>

        ${justSaved ? `<div class="contract-saved"><span>已记录 ${esc(U.formatTime(last.at))} · ${esc(last.intensity)}</span><button class="text-link" type="button" data-action="undo-contraction">撤销</button></div>` : `<div class="contract-saved contract-saved--hint">${esc(selected)}等强度，点一下大按钮即可保存</div>`}

        ${paceHtml}

        <section class="sheet-section" style="margin-top:16px">
          <div class="sheet-section-head"><div><h3>最近宫缩</h3><p>${list.length ? `共 ${list.length} 次` : "还没有记录"}</p></div></div>
          ${rows ? `<div class="contract-list">${rows}</div>` : `<div class="card card--soft"><p class="sheet-hint">宫缩来时点一下上面的大按钮，就会出现在这里。</p></div>`}
        </section>
      </div>`,
      footer: `<button class="btn btn--ghost btn--full" type="button" data-action="close-sheet">关闭</button>`,
    };
  }

  Object.assign(JS.views, {
    contractionSheet, formatGapSec,
    photosSheet, nutritionSheet, mealSheet, medPlanForm,
    symptomsSheet,
    prenatalMoodBody, moodSheet,
    breathingSheet,
    growthSheet, growthFormSheet, milestonesSheet,
    vaccinesSheet, vaccineFormSheet,
    appointmentFormSheet, birthSheet, newbornHistorySheet,
    buildNotices, noticesSheet, inviteSheet, startFreshSheet,
  });
})();
