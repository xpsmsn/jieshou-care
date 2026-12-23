/* =========================================================
   接手 · 工具函数 & 演示 / 空白种子数据（v1.0 本地版）
   只放日期工具 / 初始数据 / 知识卡，不放 UI 与交互
   ========================================================= */
(function () {
  const JS = (window.JS = window.JS || {});
  const pad = (n) => String(n).padStart(2, "0");

  const util = {
    pad,
    dateKey(d) {
      const x = d instanceof Date ? d : util.toDate(d);
      return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
    },
    localDT(d) {
      return `${util.dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    },
    parseDT(value) {
      if (value instanceof Date) return new Date(value.getTime());
      const str = String(value || "");
      const [datePart, timePart = "00:00:00"] = str.split("T");
      const [y, m, d] = datePart.split("-").map(Number);
      const [hh, mm, ss] = timePart.split(":").map(Number);
      return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, ss || 0, 0);
    },
    toDate(value) {
      if (value instanceof Date) return new Date(value.getTime());
      const s = String(value || "");
      return s.includes("T") ? util.parseDT(s) : util.parseDT(`${s}T00:00:00`);
    },
    startOfDay(d) {
      const x = new Date((d instanceof Date ? d : util.toDate(d)).getTime());
      x.setHours(0, 0, 0, 0);
      return x;
    },
    addDays(d, n) {
      const x = new Date((d instanceof Date ? d : util.toDate(d)).getTime());
      x.setDate(x.getDate() + n);
      return x;
    },
    addMinutes(d, n) {
      const x = d instanceof Date ? d : util.toDate(d);
      return new Date(x.getTime() + n * 60000);
    },
    diffDays(a, b) {
      return Math.round((util.startOfDay(a) - util.startOfDay(b)) / 86400000);
    },
    weekdayCN(d) {
      return "周" + "日一二三四五六"[util.toDate(d).getDay()];
    },
    weekdayShort(d) {
      return "日一二三四五六"[util.toDate(d).getDay()];
    },
    formatMD(d) {
      const x = util.toDate(d);
      return `${x.getMonth() + 1}月${x.getDate()}日`;
    },
    formatMDWeek(d) {
      const x = util.toDate(d);
      return `${x.getMonth() + 1}月${x.getDate()}日 · ${util.weekdayCN(x)}`;
    },
    formatTime(d) {
      const x = util.toDate(d);
      return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
    },
    formatTimeSec(d) {
      const x = util.toDate(d);
      return `${pad(x.getHours())}:${pad(x.getMinutes())}:${pad(x.getSeconds())}`;
    },
    relativeDay(value, now) {
      const d = util.toDate(value);
      const today = util.startOfDay(now || new Date());
      const diff = util.diffDays(d, today);
      if (diff === 0) return "今天";
      if (diff === 1) return "明天";
      if (diff === 2) return "后天";
      if (diff === -1) return "昨天";
      if (diff === -2) return "前天";
      return util.formatMD(d);
    },
    formatDuration(mins) {
      const m = Math.max(0, Math.round(Number(mins) || 0));
      if (m < 60) return `${m} 分钟`;
      const h = Math.floor(m / 60);
      const r = m % 60;
      return r ? `${h} 小时 ${r} 分` : `${h} 小时`;
    },
    formatClock(ms) {
      const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    },
    daysUntil(value, now) {
      return util.diffDays(util.toDate(value), now || new Date());
    },
    minutesSince(value, now) {
      return Math.max(0, Math.round(((now || new Date()).getTime() - util.toDate(value).getTime()) / 60000));
    },
    timeAgo(value, now) {
      const diff = util.minutesSince(value, now);
      if (diff < 1) return "刚刚";
      if (diff < 60) return `${diff} 分钟前`;
      const h = Math.floor(diff / 60);
      const m = diff % 60;
      if (h < 24) return m ? `${h} 小时 ${m} 分前` : `${h} 小时前`;
      return `${Math.floor(h / 24)} 天前`;
    },
    esc(value) {
      return String(value == null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    },
    uid(prefix) {
      return `${prefix || "id"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    },
    clamp(n, min, max) {
      return Math.min(max, Math.max(min, n));
    },
    int(value, fallback) {
      const n = Number(value);
      return Number.isFinite(n) ? Math.round(n) : fallback;
    },
  };

  /* 常见食物份量估算（仅作记录参考，不构成营养处方） */
  const mealFoods = [
    { id: "congee", cat: "主食", name: "小米粥", portion: "1 碗", kcal: 110, protein: 3 },
    { id: "rice", cat: "主食", name: "米饭", portion: "1 碗", kcal: 230, protein: 4 },
    { id: "bread", cat: "主食", name: "全麦面包", portion: "2 片", kcal: 160, protein: 8 },
    { id: "corn", cat: "主食", name: "玉米", portion: "1 根", kcal: 110, protein: 4 },
    { id: "sweetpotato", cat: "主食", name: "红薯", portion: "1 个", kcal: 130, protein: 2 },
    { id: "noodle", cat: "主食", name: "面条", portion: "1 碗", kcal: 280, protein: 9 },
    { id: "baozi", cat: "主食", name: "包子", portion: "1 个", kcal: 200, protein: 8 },
    { id: "egg", cat: "蛋白", name: "水煮蛋", portion: "1 个", kcal: 70, protein: 6 },
    { id: "friedegg", cat: "蛋白", name: "煎蛋", portion: "1 个", kcal: 120, protein: 7 },
    { id: "milk", cat: "蛋白", name: "牛奶", portion: "250ml", kcal: 150, protein: 8 },
    { id: "yogurt", cat: "蛋白", name: "无糖酸奶", portion: "1 杯", kcal: 130, protein: 7 },
    { id: "soymilk", cat: "蛋白", name: "豆浆", portion: "300ml", kcal: 120, protein: 9 },
    { id: "meat", cat: "蛋白", name: "瘦肉", portion: "100g", kcal: 200, protein: 20 },
    { id: "fish", cat: "蛋白", name: "鱼虾", portion: "100g", kcal: 120, protein: 18 },
    { id: "tofu", cat: "蛋白", name: "豆腐", portion: "1 块", kcal: 90, protein: 8 },
    { id: "greens", cat: "蔬果", name: "青菜", portion: "1 份", kcal: 80, protein: 3 },
    { id: "tomato", cat: "蔬果", name: "番茄", portion: "1 个", kcal: 30, protein: 1 },
    { id: "cucumber", cat: "蔬果", name: "黄瓜", portion: "1 根", kcal: 30, protein: 1 },
    { id: "apple", cat: "蔬果", name: "苹果", portion: "1 个", kcal: 90, protein: 0 },
    { id: "banana", cat: "蔬果", name: "香蕉", portion: "1 根", kcal: 100, protein: 1 },
    { id: "orange", cat: "蔬果", name: "橙子", portion: "1 个", kcal: 60, protein: 1 },
    { id: "nuts", cat: "加餐", name: "坚果", portion: "1 小把", kcal: 160, protein: 5 },
    { id: "biscuit", cat: "加餐", name: "苏打饼干", portion: "2 片", kcal: 80, protein: 2 },
    { id: "youtiao", cat: "加餐", name: "油条", portion: "1 根", kcal: 230, protein: 4 },
    { id: "cake", cat: "加餐", name: "蛋糕", portion: "1 块", kcal: 260, protein: 4 },
    { id: "milktea", cat: "加餐", name: "奶茶", portion: "1 杯", kcal: 300, protein: 3 },
  ];

  const knowledgeCards = [
    {
      id: "kb-how",
      tag: "胎动",
      title: "胎动怎么数？先记住这 3 件事",
      summary: "固定时段 · 连续动算一次 · 以医生要求为准",
      time: "2 分钟",
      body:
        "<p>很多医院会建议孕晚期<strong>每天固定时段数 1 小时</strong>；也有医生会建议早、中、晚各数 1 小时。具体时长、频率和判断标准，<strong>以你的产检医生要求为准</strong>。</p>" +
        "<ul><li>选一个安静、能专注的时段，排空膀胱，左侧卧、半卧或坐着都可以。</li>" +
        "<li>一般连续动几下算一次；如果两下之间隔了很久，可以算两次。打嗝不算胎动。</li>" +
        "<li>点「开始记录」后计时自动走；每感受到一次胎动点「记录一次」，结束自动统计。</li></ul>" +
        "<p>不要用别人的数字吓自己。医生如果给了具体阈值或方法，请优先按医生的来。</p>",
    },
    {
      id: "kb-when",
      tag: "要就医",
      title: "哪些情况不要等，直接联系医院？",
      summary: "胎动明显减少/消失、破水、出血、规律宫缩",
      time: "2 分钟",
      body:
        "<p>App 只能帮你记录，<strong>不能判断宝宝是否安全</strong>。出现下面任一情况，请尽快联系产检医院/产科急诊，不要等到第二天，也不要只靠继续数胎动观察：</p>" +
        "<ul><li><strong>胎动明显减少，或比平时明显不一样</strong>，甚至长时间没有胎动。</li>" +
        "<li>破水（清水样液体，尤其量多、有异味或发绿）、阴道出血增多。</li>" +
        "<li>规律宫缩越来越密、持续剧烈腹痛、剧烈头痛、视物模糊、胸闷气短。</li>" +
        "<li>你直觉觉得“不对劲”，即使说不出原因，也请联系医院。</li></ul>" +
        "<p>紧急情况拨打 120 或前往急诊；不要独自驾车。</p>",
    },
    {
      id: "kb-visit",
      tag: "产检",
      title: "产检前一晚，装好这一个袋子",
      summary: "证件、产检本、上次报告、问题清单",
      time: "2 分钟",
      body:
        "<p>陪检最怕“到了医院才发现少带一样”。前一晚和妈妈一起把资料装进一个文件袋：</p>" +
        "<ul><li><strong>证件</strong>：双方身份证、医保卡/就诊卡、母子健康手册。</li>" +
        "<li><strong>资料</strong>：上次检查报告、正在吃的药/补充剂清单。</li>" +
        "<li><strong>问题</strong>：把最想问的 3 件事写下来，进诊室直接念，别靠临场回忆。</li>" +
        "<li><strong>补给</strong>：水杯、小零食、充电宝；需要空腹/憋尿的项目提前确认。</li></ul>" +
        "<p>进诊室后由爸爸负责记“医生原话 + 下次预约”，出来再一起核对。</p>",
    },
    {
      id: "kb-labor",
      tag: "临产",
      title: "真假宫缩怎么分？5-1-1 是什么？",
      summary: "什么时候该出发去医院，一眼对照",
      time: "3 分钟",
      body:
        "<p><strong>5-1-1</strong> 是常用的就医提示之一：宫缩大约每 <strong>5 分钟</strong>一次、每次持续约 <strong>1 分钟</strong>、并保持约 <strong>1 小时</strong>。但它不是诊断，具体以产检医院/医生给您的指引为准。</p>" +
        "<ul><li><strong>假性宫缩</strong>：间隔不规律、强度忽强忽弱，休息或换姿势后常缓解。</li>" +
        "<li><strong>需尽快联系医院</strong>：规律宫缩越来越密、破水、出血增多、胎动明显减少、持续剧烈腹痛。</li>" +
        "<li>初产妇、经产妇、疤痕子宫、胎位异常等要求不同，请提前和医院确认“什么情况直接去产房/急诊”。</li></ul>" +
        "<p>出现破水：记录时间和羊水颜色，垫高臀部，尽快去医院；不要自行阴道冲洗。</p>",
    },
    {
      id: "kb-sleep",
      tag: "新生儿",
      title: "新生儿安全睡眠，先做对这 5 件事",
      summary: "夜里最累的时候，记住这张卡",
      time: "2 分钟",
      body:
        "<ul><li><strong>仰卧</strong>：每次睡觉都让宝宝仰卧，除非医生因特殊疾病另有交代。</li>" +
        "<li><strong>睡自己的婴儿床</strong>：同房不同床，婴儿床紧靠大人床。</li>" +
        "<li><strong>床面硬、空</strong>：不放枕头、厚被、毛绒玩具、防撞床围，避免蒙头。</li>" +
        "<li><strong>不过热</strong>：摸后颈判断冷热，避免多层包裹；不用松散毯子盖住头脸。</li>" +
        "<li><strong>清醒时多趴</strong>：大人看护下做 tummy time，睡觉时必须翻回仰卧。</li></ul>" +
        "<p>如果宝宝出现呼吸异常、口唇发青、叫不醒或喂养明显变差，立即就医。</p>",
    },
    {
      id: "kb-feed",
      tag: "新生儿",
      title: "宝宝吃够了吗？先看这 3 个信号",
      summary: "吃奶、尿布、体重趋势，交给儿保医生一起看",
      time: "2 分钟",
      body:
        "<p>刚出生前几周，喂养和排便变化很快。App 只帮你把事实记下来，<strong>是否“吃够”要结合体重增长和儿保医生评估</strong>。</p>" +
        "<ul><li>记录每次喂养的方式、时长/奶量，以及每天湿/脏尿布次数。</li>" +
        "<li>如果宝宝<strong>吃奶明显变差、超过 6–8 小时没有湿尿布、口唇干、精神差或黄疸加重</strong>，请及时联系儿保/儿科。</li>" +
        "<li>不要只凭一次奶量判断；看 24 小时的总趋势，复诊时把记录给医生看。</li></ul>",
    },
    {
      id: "kb-vaccine",
      tag: "疫苗/复查",
      title: "42 天复查和下一针疫苗，别漏",
      summary: "带什么、问什么、什么以门诊为准",
      time: "2 分钟",
      body:
        "<ul><li><strong>乙肝疫苗第 2 剂</strong>通常在满 1 月龄接种；具体时间以接种门诊预约和通知为准。</li>" +
        "<li><strong>42 天复查</strong>：妈妈产后复查 + 宝宝体格检查；带出院记录、孕期资料和宝宝接种本。</li>" +
        "<li>接种前如实告知宝宝近期健康状况；接种后按门诊要求<strong>留观 30 分钟</strong>。</li>" +
        "<li>App 只做提醒和记录，<strong>不判断能不能接种</strong>；有疑问直接问接种门诊。</li></ul>",
    },
    {
      id: "kb-mood",
      tag: "妈妈",
      title: "产后情绪低落，什么时候要求助？",
      summary: "给爸爸：先听、接手、陪她找专业支持",
      time: "2 分钟",
      body:
        "<p>产后情绪波动很常见，但<strong>如果低落、焦虑、想哭、失眠或易怒持续两周以上，或影响到照顾自己/宝宝</strong>，建议联系产科、心理科或精神科专业人员评估。</p>" +
        "<ul><li>爸爸可以做的：接管一段照护让她连续睡 2–3 小时；听她说，不急着讲道理；减少不必要访客；陪她按时复查。</li>" +
        "<li><strong>立即求助</strong>：出现伤害自己或宝宝的想法、幻觉/严重混乱、完全无法照顾自己或宝宝——不要独处，立刻联系家人、医院或拨打 120/当地急救。</li>" +
        "<li>把“你怎么了”换成“今天我能替你做什么”，把“别想太多”换成“我在”。</li></ul>",
    },
    {
      id: "kb-meds",
      tag: "用药",
      title: "孕期用药：别硬扛，也别自己加量",
      summary: "先问产科医生或药师；把正在吃的都列出来",
      time: "2 分钟",
      body:
        "<p>不是所有药在孕期都不能用，也不是“天然、中成药”就一定安全。需要用药时，主动告诉医生你怀孕多少周，以及正在吃的处方药、非处方药和保健品。</p>" +
        "<ul><li><strong>不要自行停药、加量、换药</strong>，也不要用来历不明的偏方或代购药。</li>" +
        "<li>发烧、感染、持续呕吐、剧烈头痛等不适<strong>及时就医</strong>，不要硬扛。</li>" +
        "<li>把药盒或一张用药清单带给产科医生/药师核对；是否适合用、用多久，由专业人员判断。</li></ul>" +
        "<p>本 App 的用药提醒只按你或医生填写的内容提醒，不提供剂量、停药或换药建议。</p>",
    },
    {
      id: "kb-nutrition",
      tag: "营养",
      title: "孕期吃得对：先看餐盘，再谈补剂",
      summary: "主食、蛋白、蔬果搭配；补剂按医生建议",
      time: "2 分钟",
      body:
        "<p>孕期饮食不用追求“大补”，规律、均衡、少生冷更重要。可以大致记住：每餐有主食（粗细搭配）、优质蛋白（鱼禽蛋瘦肉、豆制品）和蔬菜，水果适量。</p>" +
        "<ul><li><strong>少量多餐</strong>，孕吐明显时先保证能吃进去，再慢慢补足。</li>" +
        "<li>叶酸、铁、钙、维生素 D 等<strong>是否需要补、补多少，按产检医生或营养门诊建议</strong>；不要自己叠加多种复合补剂。</li>" +
        "<li>避免酒精、未煮熟的肉蛋奶和生食水产；鱼类选择低汞品种，具体饮食禁忌听医生。</li>" +
        "<li>体重增长目标由医生结合孕前体重和孕周判断，不拿别人的数字要求自己。</li></ul>",
    },
    {
      id: "kb-recovery",
      tag: "产后",
      title: "产后伤口、恶露和疼痛：哪些要联系医院",
      summary: "发烧、出血增多、异味、伤口红肿化脓别等",
      time: "2 分钟",
      body:
        "<p>产后 4–6 周有恶露很常见，通常会由多到少、颜色逐渐变浅。但出现下面任一情况，请联系产科或去急诊，不要只在家观察：</p>" +
        "<ul><li><strong>发烧 ≥38℃</strong>，或寒战、明显乏力。</li>" +
        "<li><strong>出血明显增多</strong>、排出大血块，或恶露有明显异味。</li>" +
        "<li>伤口红肿、渗液、化脓，或疼痛越来越重。</li>" +
        "<li>小便困难、下腹剧痛、单侧腿肿痛，或情绪持续崩溃、无助。</li></ul>" +
        "<p>不自行冲洗阴道或使用偏方；按医嘱复查（通常在产后 42 天左右）。</p>",
    },
    {
      id: "kb-crying",
      tag: "新生儿",
      title: "宝宝总哭？先排查这 4 件事，再稳住自己",
      summary: "饿了 / 尿了 / 困了 / 太热太冷；照护者先换手",
      time: "2 分钟",
      body:
        "<p>哭是宝宝表达需求的方式。可以先按顺序排查：<strong>饿了、尿布湿脏、困了想睡、穿盖太多或太少</strong>。有时只是需要被抱一会儿。</p>" +
        "<ul><li>可以试：抱起来轻拍、轻柔白噪音、让家人轮换接手；飞机抱等姿势先请教医护人员。</li>" +
        "<li><strong>不要摇晃宝宝</strong>。如果怎么哄都不停，或伴发烧、吃奶明显变差、呕吐、呼吸异常、精神差，请及时联系儿科/儿保。</li>" +
        "<li>照护者快绷不住时，把宝宝安全放回婴儿床，离开几分钟慢慢呼吸，或叫家人接手；<strong>不要带着情绪抱娃</strong>。</li></ul>",
    },
  ];

  function makeTapOffsets(count, durationSec) {
    const n = Math.max(0, Math.round(count));
    const d = Math.max(10, Math.round(durationSec));
    const out = [];
    for (let i = 0; i < n; i++) {
      const base = (d * (i + 1)) / (n + 1);
      const wobble = i % 2 === 0 ? -1 : 1;
      out.push(util.clamp(Math.round(base + wobble * Math.min(30, d * 0.03)), 1, Math.max(1, d - 1)));
    }
    return out.sort((a, b) => a - b);
  }

  function defaultVaccines(birthKey, opts) {
    const o = opts || {};
    const birth = util.toDate(birthKey);
    const due = (n) => util.dateKey(util.addDays(birth, n));
    const at = (n, h) => { const d = util.addDays(birth, n); d.setHours(h, 10, 0, 0); return util.localDT(d); };
    const base = [
      { id: "vac-hb1", system: true, kind: "vaccine", title: "乙肝疫苗 第 1 剂", planLabel: "出生时", due: due(0), place: "出生医院 / 接种门诊", note: "出生后尽早接种；以接种门诊和接种本为准。" },
      { id: "vac-bcg", system: true, kind: "vaccine", title: "卡介苗", planLabel: "出生时", due: due(0), place: "出生医院 / 接种门诊", note: "出生后尽早接种；以接种门诊和接种本为准。" },
      { id: "vac-hb2", system: true, kind: "vaccine", title: "乙肝疫苗 第 2 剂", planLabel: "1 月龄", due: due(30), place: "社区卫生服务中心 · 预防接种门诊", note: "带接种本；接种后按门诊要求留观。" },
      { id: "vac-42d", system: true, kind: "checkup", title: "42 天复查（妈妈 + 宝宝）", planLabel: "42 天", due: due(42), place: "市妇幼保健院 · 产后复查门诊", note: "妈妈产后复查 + 宝宝体格检查；带上孕期和出院记录。" },
      { id: "vac-ipv1", system: true, kind: "vaccine", title: "脊灰灭活疫苗 第 1 剂", planLabel: "2 月龄", due: due(60), place: "社区卫生服务中心 · 预防接种门诊", note: "具体疫苗种类与预约时间以接种门诊为准。" },
      { id: "vac-dtap1", system: true, kind: "vaccine", title: "百白破疫苗 第 1 剂", planLabel: "3 月龄", due: due(90), place: "社区卫生服务中心 · 预防接种门诊", note: "具体疫苗种类与预约时间以接种门诊为准。" },
      { id: "vac-ipv2", system: true, kind: "vaccine", title: "脊灰疫苗 第 2 剂", planLabel: "3 月龄", due: due(90), place: "社区卫生服务中心 · 预防接种门诊", note: "具体疫苗种类与预约时间以接种门诊为准。" },
      { id: "vac-check3m", system: true, kind: "checkup", title: "3 月龄儿保体检", planLabel: "3 月龄", due: due(90), place: "社区卫生服务中心 · 儿保门诊", note: "生长发育评估、喂养与养育指导；具体时间以儿保门诊预约为准。" },
    ];
    return base.map((v) => {
      const isBirth = v.id === "vac-hb1" || v.id === "vac-bcg";
      const done = !!o.birthDone && isBirth;
      return Object.assign({}, v, { done, doneAt: done ? at(0, o.birthDone ? 10 : 0) : "" });
    });
  }

  function createSeed(nowArg) {
    const now = nowArg || new Date();
    const today = util.startOfDay(now);
    const dueDate = util.addDays(today, 25);
    const birthDate = util.addDays(today, -11);
    const todayKey = util.dateKey(today);

    const dtAgo = (mins) => util.localDT(util.addMinutes(now, -mins));
    const atDay = (offset, h, m) => {
      const d = util.addDays(today, offset);
      d.setHours(h, m, 0, 0);
      return d;
    };
    const fixedDT = (offset, h, m, sec = 0) => {
      const d = atDay(offset, h, m);
      d.setSeconds(sec, 0);
      return util.localDT(d);
    };
    const datePlus = (n) => util.dateKey(util.addDays(today, n));
    const birthKey = util.dateKey(birthDate);
    const ageOn = (key) => Math.max(1, util.diffDays(util.toDate(key), birthDate) + 1);
    const vaccines = defaultVaccines(birthKey, { birthDone: true });
    const birthAt = (h, m, s = 0) => fixedDT(-11, h, m, s);

    function fixedFetal(id, daysAgo, h, m, durationMin, count, position, note) {
      const start = atDay(-daysAgo, h, m);
      const end = util.addMinutes(start, durationMin);
      const dur = durationMin * 60;
      return {
        id, date: util.dateKey(start), startedAt: util.localDT(start), endedAt: util.localDT(end),
        durationSec: dur, pausedSec: 0, count, tapOffsets: makeTapOffsets(count, dur),
        source: "timer", position, note, createdAt: util.localDT(end), updatedAt: util.localDT(end),
      };
    }

    const todayFetal = (() => {
      const end = now.getTime() - today.getTime() > 5 * 60000 ? util.addMinutes(now, -3) : new Date(now.getTime());
      let start = new Date(Math.max(today.getTime() + 1000, end.getTime() - 38 * 60000));
      if (end.getTime() - start.getTime() < 60000) start = new Date(end.getTime() - 60000);
      const dur = Math.max(30, Math.round((end.getTime() - start.getTime()) / 1000));
      return {
        id: "sess-today-1", date: util.dateKey(start), startedAt: util.localDT(start), endedAt: util.localDT(end),
        durationSec: dur, pausedSec: 0, count: 4, tapOffsets: makeTapOffsets(4, dur),
        source: "timer", position: "左侧卧", note: "安静环境下记录", createdAt: util.localDT(end), updatedAt: util.localDT(end),
      };
    })();

    const sessions = [
      todayFetal,
      fixedFetal("sess-d1-a", 1, 9, 5, 50, 6, "坐位", "早餐后，宝宝比较活跃"),
      fixedFetal("sess-d1-b", 1, 21, 10, 55, 7, "左侧卧", "睡前安静时记录"),
      fixedFetal("sess-d2", 2, 20, 30, 50, 6, "左侧卧", ""),
      fixedFetal("sess-d3", 3, 9, 0, 50, 5, "坐位", "上午产检前"),
      fixedFetal("sess-d5", 5, 20, 0, 50, 7, "左侧卧", ""),
      fixedFetal("sess-d6", 6, 9, 15, 45, 6, "半卧", "周末早上"),
      fixedFetal("sess-d7", 7, 20, 10, 60, 6, "左侧卧", ""),
    ].sort((a, b) => (a.endedAt < b.endedAt ? 1 : a.endedAt > b.endedAt ? -1 : 0));

    const newbornEvents = [
      { id: "nb-sleep-1", type: "sleep", at: dtAgo(360), endAt: dtAgo(300), kind: "小睡", minutes: 60, ongoing: false, note: "" },
      { id: "nb-feed-1", type: "feed", at: dtAgo(390), method: "瓶喂", amount: 100, side: "", minutes: null, note: "母乳瓶喂" },
      { id: "nb-diaper-1", type: "diaper", at: dtAgo(400), kind: "脏", note: "" },
      { id: "nb-feed-2", type: "feed", at: dtAgo(260), method: "亲喂", amount: null, side: "左 12 分 / 右 8 分", minutes: 20, note: "" },
      { id: "nb-diaper-2", type: "diaper", at: dtAgo(270), kind: "湿", note: "" },
      { id: "nb-sleep-2", type: "sleep", at: dtAgo(200), endAt: dtAgo(120), kind: "夜睡", minutes: 80, ongoing: false, note: "夜里两点半醒了一次" },
      { id: "nb-feed-3", type: "feed", at: dtAgo(130), method: "瓶喂", amount: 90, side: "", minutes: null, note: "配方奶" },
      { id: "nb-diaper-3", type: "diaper", at: dtAgo(140), kind: "湿", note: "" },
      { id: "nb-temp-1", type: "temp", at: dtAgo(150), value: 36.8, note: "耳温" },
      { id: "nb-vac-hb1", type: "vaccine", vaccineId: "vac-hb1", title: "乙肝疫苗 第 1 剂", place: "出生医院", at: birthAt(10, 15), note: "出生当天接种" },
      { id: "nb-vac-bcg", type: "vaccine", vaccineId: "vac-bcg", title: "卡介苗", place: "出生医院", at: birthAt(10, 20), note: "出生当天接种" },
      { id: "nb-handoff-seed", type: "handoff", to: "爸爸", at: dtAgo(150), note: "夜间班交给爸爸；妈妈先休息" },
    ].sort((a, b) => (a.at < b.at ? 1 : -1));

    return {
      version: 4,
      demoSeed: true,
      theme: "light",
      stage: "pregnancy",
      recordsTab: "pregnancy",
      profile: {
        motherName: "林晓",
        fatherName: "周航",
        babyName: "小满",
        dueDate: datePlus(25),
        babyBirthDate: datePlus(-11),
        hospital: "市妇幼保健院 · 产科",
        nextCheckup: {
          date: datePlus(3),
          time: "08:30",
          items: "胎心监护 · 血压体重 · 尿常规",
          place: "市妇幼保健院 · 产科",
        },
      },
      family: [
        { id: "fam-1", name: "林晓", role: "妈妈", roleKey: "owner", detail: "数据所有者 · 全部权限", tone: "accent" },
        { id: "fam-2", name: "周航", role: "爸爸", roleKey: "co-caregiver", detail: "共同照护者 · 可记录 / 导出", tone: "green" },
        { id: "fam-3", name: "奶奶", role: "祖辈", roleKey: "viewer", detail: "只看交接摘要与里程碑 · 只读", tone: "blue" },
        { id: "fam-4", name: "王阿姨", role: "月嫂", roleKey: "temporary", detail: "临时照护者 · 7 天后自动失效", tone: "purple" },
      ],
      appointments: [
        {
          id: "appt-1", date: datePlus(3), time: "08:30", items: "胎心监护 · 血压体重 · 尿常规",
          hospital: "市妇幼保健院 · 产科", prep: ["医保卡 / 就诊卡", "母子健康手册", "上次检查报告", "问题清单", "充电宝 + 水杯"],
          questions: ["胎动偶尔变少，需要马上来医院吗？", "最近脚肿得厉害，需要查什么？", "目前顺产条件怎么样？"], done: false,
        },
        {
          id: "appt-2", date: datePlus(10), time: "08:30", items: "B 超 · 胎心监护 · 产检评估",
          hospital: "市妇幼保健院 · 产科", prep: ["医保卡 / 就诊卡", "母子健康手册", "产检资料袋"],
          questions: ["宝宝预估体重和胎位？", "什么情况直接来产房？"], done: false,
        },
      ],
      visits: [
        {
          id: "visit-1", date: datePlus(-4), time: "09:10",
          doctorNote: "胎心监护反应型；血压 112/72；体重 64.2kg。医生说目前平稳，继续每天数胎动，下次 36 周+6 复查。",
          metrics: "血压 112/72 · 体重 64.2 kg · 胎心 142 次/分", nextDate: datePlus(3), photoName: "",
        },
        {
          id: "visit-2", date: datePlus(-11), time: "09:25",
          doctorNote: "血常规、尿常规未见明显异常；胎心正常。预约 36 周后每周产检。",
          metrics: "血压 108/70 · 体重 63.1 kg · 胎心 148 次/分", nextDate: datePlus(-4), photoName: "",
        },
      ],
      sessions,
      activeSession: null,
      contractions: [
        { id: "con-1", date: util.dateKey(atDay(-1, 21, 20)), at: fixedDT(-1, 21, 20), durationSec: 35, intervalMin: 12, intensity: "轻", note: "休息后缓解，假性宫缩" },
      ],
      vitals: [
        { id: "vit-1", date: util.dateKey(atDay(-1, 8, 5)), at: fixedDT(-1, 8, 5), weight: 64.2, systolic: 112, diastolic: 72, note: "晨起排尿后" },
        { id: "vit-2", date: util.dateKey(atDay(-4, 8, 10)), at: fixedDT(-4, 8, 10), weight: 63.8, systolic: 110, diastolic: 70, note: "" },
      ],
      hospitalBag: [
        { id: "bag-1", group: "证件", text: "双方身份证、医保卡、母子健康手册", done: true },
        { id: "bag-2", group: "证件", text: "产检资料袋、银行卡 / 少量现金", done: true },
        { id: "bag-3", group: "妈妈", text: "产褥垫 10 片、夜用卫生巾", done: true },
        { id: "bag-4", group: "妈妈", text: "哺乳内衣、防溢乳垫", done: false },
        { id: "bag-5", group: "妈妈", text: "宽松睡衣、拖鞋、出院衣物", done: true },
        { id: "bag-6", group: "宝宝", text: "NB 纸尿裤、和尚服、包被", done: true },
        { id: "bag-7", group: "宝宝", text: "小罐奶粉（备用）、硅胶勺", done: false },
        { id: "bag-8", group: "爸爸", text: "充电宝、长线、保温杯、零食", done: false },
        { id: "bag-9", group: "爸爸", text: "入院路线 / 停车位置 / 联系人电话", done: false },
      ],
      birthInfo: {
        date: util.dateKey(birthDate), time: "14:26", weightG: 3300, heightCm: 50, delivery: "顺产", hospital: "市妇幼保健院",
      },
      newbornEvents,
      handoff: {
        current: "爸爸",
        shiftStart: util.localDT(util.addMinutes(now, -150)),
        momStatus: "已睡 1 小时 40 分",
        note: "拍嗝后右侧卧 10 分钟；妈妈今天伤口有点疼，夜里尽量别叫醒她。",
        todo: "02:50 喂一次；03:10 换尿布后记录。",
      },
      momLogs: [
        { date: todayKey, mood: "平稳", pain: "轻", lochia: "正常", sleepHours: 5.5, note: "", shared: true },
        { date: datePlus(-1), mood: "疲惫", pain: "轻", lochia: "正常", sleepHours: 5, note: "夜里起了两次，白天补觉。", shared: true },
        { date: datePlus(-2), mood: "焦虑", pain: "中", lochia: "正常", sleepHours: 4.5, note: "", shared: false },
      ],
      vaccines,
      medPlans: [
        { id: "med-1", stage: "pregnancy", title: "叶酸", doseText: "按医生嘱咐的剂量", time: "08:00", timing: "早餐后", enabled: true, note: "如医生已开具；不自行加减。" },
        { id: "med-2", stage: "pregnancy", title: "钙片", doseText: "按医生嘱咐的剂量", time: "20:00", timing: "晚餐后", enabled: true, note: "如医生已建议补钙；具体听产检医生。" },
        { id: "med-3", stage: "newborn", title: "产后补铁", doseText: "按出院医嘱的剂量", time: "09:00", timing: "早餐后", enabled: true, note: "仅按出院医嘱；如未开具可删除。" },
      ],
      medLogs: [
        { id: "medlog-1", date: todayKey, planId: "med-1", takenAt: "08:05" },
      ],
      nutritionLogs: [
        { date: todayKey, water: 5, meals: { breakfast: true, lunch: true, dinner: false, snack: false }, note: "中午吃了瘦肉和青菜", updatedAt: util.localDT(now) },
      ],
      mealLogs: [
        { id: "meal-1", date: todayKey, meal: "breakfast", at: (() => { const d = new Date(now); d.setHours(8, 10, 0, 0); return util.localDT(d); })(), items: [{ id: "congee", name: "小米粥", portion: "1 碗", qty: 1, kcal: 110, protein: 3 }, { id: "egg", name: "水煮蛋", portion: "1 个", qty: 1, kcal: 70, protein: 6 }], kcal: 180, protein: 9, note: "", source: "quick" },
      ],
      symptoms: [
        { id: "sym-1", date: datePlus(-1), at: fixedDT(-1, 16, 30), symptom: "腰背痛", severity: "轻", note: "久坐后明显，活动后好些", createdAt: fixedDT(-1, 16, 31) },
        { id: "sym-2", date: datePlus(-3), at: fixedDT(-3, 18, 0), symptom: "水肿", severity: "轻", note: "下午脚踝有点肿，抬高后缓解", createdAt: fixedDT(-3, 18, 1) },
      ],
      prenatalMoods: [
        { date: todayKey, mood: "平稳", sleepHours: 7, note: "", shared: true, updatedAt: util.localDT(now) },
        { date: datePlus(-1), mood: "疲惫", sleepHours: 6, note: "昨晚醒了几次", shared: true, updatedAt: fixedDT(-1, 20, 10) },
      ],
      growths: [
        { id: "gr-1", date: birthKey, ageDays: 1, weightKg: 3.3, lengthCm: 50, headCm: 34.5, note: "出生时医院测量", createdAt: birthAt(14, 40) },
        { id: "gr-2", date: datePlus(-5), ageDays: ageOn(datePlus(-5)), weightKg: 3.58, lengthCm: 51.5, headCm: 35.6, note: "家中同一台电子秤，仅作趋势参考", createdAt: fixedDT(-5, 10, 0) },
        { id: "gr-3", date: datePlus(-1), ageDays: ageOn(datePlus(-1)), weightKg: 3.82, lengthCm: 52.8, headCm: 36.2, note: "儿保门诊测量", createdAt: fixedDT(-1, 10, 15) },
      ],
      milestones: [
        { id: "ms-1", period: "0–1 月", title: "俯卧时能短暂抬头", done: true, doneAt: datePlus(-4), note: "" },
        { id: "ms-2", period: "0–1 月", title: "会注视人脸，目光短暂跟随", done: true, doneAt: datePlus(-2), note: "" },
        { id: "ms-3", period: "0–1 月", title: "听到熟悉声音会安静或转头", done: false, doneAt: "", note: "" },
        { id: "ms-4", period: "1–2 月", title: "对人出现社会性微笑", done: false, doneAt: "", note: "" },
        { id: "ms-5", period: "1–2 月", title: "发出“咕咕”等声音回应", done: false, doneAt: "", note: "" },
        { id: "ms-6", period: "1–2 月", title: "清醒时小手逐渐张开", done: false, doneAt: "", note: "" },
        { id: "ms-7", period: "2–3 月", title: "俯卧抬头更稳，能短时间支撑上身", done: false, doneAt: "", note: "" },
        { id: "ms-8", period: "2–3 月", title: "两只小手能碰到一起", done: false, doneAt: "", note: "" },
      ],
      todayTasks: {
        pregnancy: [
          { id: "tt-p1", text: "今晚数 1 小时胎动", tag: "胎动", done: false },
          { id: "tt-p2", text: "把产检资料放进一个文件袋", tag: "产检", done: false },
          { id: "tt-p3", text: "和妈妈确认待产包还缺什么", tag: "待产包", done: true },
        ],
        newborn: [
          { id: "tt-n1", text: "记下今天第一次喂养", tag: "照护", done: false },
          { id: "tt-n2", text: "洗奶瓶并消毒", tag: "家务", done: false },
          { id: "tt-n3", text: "确认 42 天复查预约", tag: "复查", done: false },
        ],
      },
      todayTasksByRole: {
        mom: {
          pregnancy: [
            { id: "tm-p1", text: "找个安静时段，数 1 小时胎动", tag: "胎动", done: false },
            { id: "tm-p2", text: "把产检资料、证件和医保卡放进同一个文件袋", tag: "产检", done: false },
            { id: "tm-p3", text: "把待产包还缺的东西写下来，交给爸爸去补", tag: "待产包", done: false },
          ],
          newborn: [
            { id: "tm-n1", text: "今天先顾好自己：喝水、吃饭、能躺就躺一会儿", tag: "自己", done: false },
            { id: "tm-n2", text: "把宝宝今天的喂养或睡眠记下来", tag: "照护", done: false },
            { id: "tm-n3", text: "确认 42 天复查的时间", tag: "复查", done: false },
          ],
        },
        dad: {
          pregnancy: [
            { id: "td-p1", text: "提醒并陪她完成今天的胎动计数", tag: "陪她", done: false },
            { id: "td-p2", text: "把产检资料、证件和医保卡收进同一个文件袋", tag: "我来", done: false },
            { id: "td-p3", text: "把待产包缺的用品补齐或下单", tag: "我来", done: false },
          ],
          newborn: [
            { id: "td-n1", text: "洗奶瓶、消毒，把尿布台补齐", tag: "我来", done: false },
            { id: "td-n2", text: "今晚 22:00 前接手 2 小时，让她连续睡一觉", tag: "接手", done: false },
            { id: "td-n3", text: "确认 42 天复查的预约和路线", tag: "复查", done: false },
          ],
        },
      },
      tasks: {
        pregnancy: [
          { id: "task-p1", text: "确认下周二产检预约与到院时间", owner: "爸爸", done: true },
          { id: "task-p2", text: "把证件、产检本、医保卡装进文件袋", owner: "爸爸", done: false },
          { id: "task-p3", text: "和妈妈对一遍待产包清单", owner: "妈妈", done: false },
          { id: "task-p4", text: "确认去医院路线与停车位置", owner: "爸爸", done: false },
        ],
        newborn: [
          { id: "task-n1", text: "洗奶瓶并消毒", owner: "爸爸", done: false },
          { id: "task-n2", text: "补货 NB 纸尿裤和湿巾", owner: "爸爸", done: false },
          { id: "task-n3", text: "预约 42 天复查", owner: "妈妈", done: false },
          { id: "task-n4", text: "今晚 22:00 前接手 2 小时", owner: "爸爸", done: true },
        ],
      },
      settings: {
        reminderEnabled: true,
        reminderTime: "20:30",
        notifyHandoff: true,
        notifyAlert: true,
        notifyDigest: true,
      },
      photos: {},
    };
  }

  function createBlank(data) {
    const d = data || {};
    const now = new Date();
    const base = createSeed(now);
    const isNewborn = d.stage === "newborn";
    const motherName = String(d.motherName || "").trim() || "妈妈";
    const fatherName = String(d.fatherName || "").trim() || "爸爸";
    const babyName = String(d.babyName || "").trim() || "宝宝";
    const hospital = String(d.hospital || "").trim() || "待填写医院";
    const todayKey = util.dateKey(now);
    const dueDate = d.dueDate || base.profile.dueDate;
    const birthDate = d.babyBirthDate || (isNewborn ? todayKey : dueDate);
    return Object.assign({}, base, {
      version: 4,
      demoSeed: false,
      photos: {},
      stage: isNewborn ? "newborn" : "pregnancy",
      recordsTab: isNewborn ? "baby" : "pregnancy",
      profile: {
        motherName, fatherName, babyName, dueDate,
        babyBirthDate: birthDate, hospital,
        nextCheckup: { date: "", time: "08:30", items: "", place: "" },
      },
      family: [
        { id: "fam-1", name: motherName, role: "妈妈", roleKey: "owner", detail: "数据所有者 · 全部权限", tone: "accent" },
        { id: "fam-2", name: fatherName, role: "爸爸", roleKey: "co-caregiver", detail: "共同照护者 · 可记录 / 导出", tone: "green" },
      ],
      appointments: [], visits: [], sessions: [], activeSession: null, contractions: [], vitals: [], newbornEvents: [],
      momLogs: [], medPlans: [], medLogs: [], nutritionLogs: [], symptoms: [], prenatalMoods: [], growths: [],
      birthInfo: isNewborn ? { date: birthDate, time: "00:00", hospital, delivery: "顺产", weightG: null, heightCm: null } : null,
      hospitalBag: base.hospitalBag.map((b) => Object.assign({}, b, { done: false })),
      handoff: { current: "爸爸", shiftStart: util.localDT(now), momStatus: "", note: "", todo: "" },
      mealLogs: [],
      todayTasks: {
        pregnancy: base.todayTasks.pregnancy.map((t) => Object.assign({}, t, { done: false })),
        newborn: base.todayTasks.newborn.map((t) => Object.assign({}, t, { done: false })),
      },
      todayTasksByRole: {
        mom: {
          pregnancy: base.todayTasksByRole.mom.pregnancy.map((t) => Object.assign({}, t, { done: false })),
          newborn: base.todayTasksByRole.mom.newborn.map((t) => Object.assign({}, t, { done: false })),
        },
        dad: {
          pregnancy: base.todayTasksByRole.dad.pregnancy.map((t) => Object.assign({}, t, { done: false })),
          newborn: base.todayTasksByRole.dad.newborn.map((t) => Object.assign({}, t, { done: false })),
        },
      },
      tasks: { pregnancy: [], newborn: [] },
      vaccines: isNewborn ? defaultVaccines(birthDate, { birthDone: false }) : defaultVaccines(todayKey, { birthDone: false }),
      milestones: base.milestones.map((m) => Object.assign({}, m, { done: false, doneAt: "", note: "" })),
    });
  }

  JS.util = util;
  JS.knowledgeCards = knowledgeCards;
  JS.seed = { createSeed, createBlank, defaultVaccines };
  JS.mealFoods = mealFoods;
})();
