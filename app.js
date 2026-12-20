(() => {
  const DATA = window.MINING_DATA;
  const STORAGE_KEY = "mining_roi_calc_state_v1";
  const APPLE_SVG = `<svg class="apple-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/></svg>`;
  const MY_RIGS = [
    { slug: "nvidia-geforce-rtx-3080-ti", short: "3080 Ti", label: "RTX 3080 Ti 桌面端", tip: "Ampere GA102 · 硬分叉将被排除" },
    { slug: "nvidia-geforce-rtx-4070-laptop", short: "4070M", label: "RTX 4070 笔记本", tip: "Ada AD104 · 草案暂未收录（关注 #465）" },
  ];
  const MY_RIG_SLUGS = new Set(MY_RIGS.map((r) => r.slug));

  // 计算我的设备在指定币种下的算力/毛收/单独净利及双卡合跑合并阶梯电费
  function evalMyRigsForCoin(ticker) {
    const tier = getTier();
    const rows = MY_RIGS.map((rig) => {
      const dev = DATA.gpus.find((g) => g.slug === rig.slug);
      if (!dev) return { rig, supported: false };
      const ce = dev.coins.find((c) => c.t === ticker);
      if (!ce) return { rig, dev, supported: false };
      const { revCny, disabled } = coinRevCny(ce, true, dev.prl_fork, state.scenario);
      const totalW = (ce.p || 0) + state.gpuOverheadW;
      const elec = calcMonthlyElec(totalW, tier, state.baseKwh);
      const elecDay = state.elecEnabled ? elec.dailyCost : 0;
      return {
        rig,
        dev,
        supported: true,
        disabled,
        h: ce.h,
        cardW: ce.p || 0,
        totalW,
        mineKwh: elec.mineKwh,
        revCny,
        elecDay,
        netDay: revCny - elecDay,
        avgRate: elec.avgRate,
        hitTier: elec.hitTier,
      };
    });
    const active = rows.filter((x) => x.supported && !x.disabled);
    let combo = null;
    if (active.length >= 2) {
      const sumW = active.reduce((s, x) => s + x.totalW, 0);
      const sumRev = active.reduce((s, x) => s + x.revCny, 0);
      const elecCombo = calcMonthlyElec(sumW, tier, state.baseKwh);
      const comboElecDay = state.elecEnabled ? elecCombo.dailyCost : 0;
      combo = {
        sumW,
        mineKwh: elecCombo.mineKwh,
        sumRev,
        elecDay: comboElecDay,
        elecMonth: state.elecEnabled ? elecCombo.marginal : 0,
        netDay: sumRev - comboElecDay,
        avgRate: elecCombo.avgRate,
        hitTier: elecCombo.hitTier,
      };
    }
    return { rows, combo };
  }

  const DEFAULT_STATE = {
    tab: "overview",
    overviewTab: "summary", // summary | stress | roi100 | cnrank
    cnRankType: "gpu", // gpu | cpu
    coinDetailTab: "chart", // chart | fundamental | algo | hardware
    appleTab: "chart", // chart | table | prl
    forkTab: "qa", // qa | matrix | rtx50 | cloudcap
    cloudTier: "median", // floor | median
    cloudPad: 10, // 0 | 10 | 20 (%)
    cloudAnchorId: "vast_5080",
    cloudCustomUsdH: "",
    elecEnabled: true,
    presetId: "shanghai",
    customTier: { t1: 0.55, t2: 0.60, t3: 0.85, lim1: 240, lim2: 400 },
    baseKwh: 200,
    gpuOverheadW: 50,
    cpuOverheadW: 40,
    gpuPlatformCost: 0,
    cpuPlatformCost: 600,
    priceMode: "used", // 'used' | 'new'
    residualPct: 0,
    minGpuMonth: 0, // GPU 最低月净收益过滤门槛 (¥/月)，0 表示不限
    excludeForkInvalid: false, // 是否全站排除 PRL PIP-3 分叉后失效的显卡
    scenario: "current", // current | fork_base | fork_squeeze50 | fork_squeeze80 | prl_down50 | prl_up50
    // GPU 筛选
    gpuSearch: "",
    gpuFilter: "all", // all | cn | whitelist | excluded | rtx50 | rtx40 | rtx30 | cmp | amd | profit
    gpuSort: "payback", // payback | netDay | grossDay | roiYear | price | eff
    gpuLimit: 500,
    // CPU 筛选
    cpuSearch: "",
    cpuFilter: "all", // all | cn | ryzen | epyc | intel | profit
    cpuSort: "payback",
    cpuLimit: 500,
    // 币种筛选
    coinFilter: "all", // all | GPU | CPU
    roiScope: "home", // home (只考虑家用级) | all (全部硬件含矿卡/服务器/算力卡)
    roiType: "both", // both | gpu | cpu
    activeCoin: null, // 当前查看的币种 ticker（进入独立子界面）
    showForkPage: false, // 是否查看 PRL 硬分叉强解释专栏
    // 自定义设备价格覆盖 { slug: number }
    customPrices: {},
    // 在线刷新的汇率倍比
    liveRatesMultiplier: {},
    liveUsdCny: null,
    liveTime: null,
  };

  let state = loadState();

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        return { ...DEFAULT_STATE, ...saved, gpuLimit: 500, cpuLimit: 500, liveRatesMultiplier: {}, liveUsdCny: null, liveTime: null };
      }
    } catch {}
    return { ...DEFAULT_STATE };
  }

  function saveState() {
    try {
      const { liveRatesMultiplier, liveUsdCny, liveTime, ...persist } = state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persist));
    } catch {}
  }

  function getUsdCny() {
    return state.liveUsdCny || DATA.meta.usd_cny;
  }

  function getTier() {
    if (state.presetId === "custom") return state.customTier;
    return DATA.tier_presets.find((p) => p.id === state.presetId) || DATA.tier_presets[0];
  }

  // 分段累进居民阶梯电费（元/月）
  function calcBill(kwh, tier) {
    if (kwh <= 0) return 0;
    const k1 = Math.min(kwh, tier.lim1);
    const k2 = Math.max(0, Math.min(kwh, tier.lim2) - tier.lim1);
    const k3 = Math.max(0, kwh - tier.lim2);
    return k1 * tier.t1 + k2 * tier.t2 + k3 * tier.t3;
  }

  function calcMonthlyElec(totalW, tier, baseKwh) {
    const mineKwh = (totalW * 24 * 30) / 1000;
    const before = calcBill(baseKwh, tier);
    const after = calcBill(baseKwh + mineKwh, tier);
    const marginal = after - before;
    const avgRate = mineKwh > 0 ? marginal / mineKwh : tier.t1;
    const endKwh = baseKwh + mineKwh;
    const hitTier = endKwh > tier.lim2 ? 3 : endKwh > tier.lim1 ? 2 : 1;
    return { mineKwh, marginal, dailyCost: marginal / 30, avgRate, hitTier, endKwh };
  }

  function scenarioLabel(sc) {
    const map = {
      current: "分叉前现状",
      fork_base: "PRL分叉·老卡切次优币",
      fork_squeeze50: "分叉+老币算力挤兑(-50%)",
      fork_squeeze80: "分叉+极端踩踏(-80%)",
      fork_wl_70: "红利·PRL算力剩70%(×1.43)",
      fork_wl_50: "红利·PRL算力腰斩(×2.0)",
      fork_wl_30: "红利·PRL算力剩30%(×3.33)",
      prl_down50: "PRL币价腰斩(-50%)",
      prl_up50: "PRL币价大涨(+50%)",
    };
    return map[sc] || sc;
  }

  function getDevicePrice(dev) {
    if (state.customPrices[dev.slug] != null && state.customPrices[dev.slug] > 0) {
      return { price: Number(state.customPrices[dev.slug]), kind: "自定", isCustom: true };
    }
    if (state.priceMode === "new") {
      if (dev.p_new != null) return { price: dev.p_new, kind: "全新", isCustom: false };
      if (dev.p_used != null) return { price: dev.p_used, kind: "仅二手", isCustom: false };
    } else {
      if (dev.p_used != null) return { price: dev.p_used, kind: "二手", isCustom: false };
      if (dev.p_new != null) return { price: dev.p_new, kind: "全新", isCustom: false };
    }
    return { price: 0, kind: "暂无", isCustom: false };
  }

  function findDeviceBySlug(slug) {
    const g = DATA.gpus.find((x) => x.slug === slug);
    if (g) return { dev: g, isGpu: true };
    const c = DATA.cpus.find((x) => x.slug === slug);
    if (c) return { dev: c, isGpu: false };
    return null;
  }

  function countCustomPrices() {
    return Object.keys(state.customPrices || {}).filter((k) => Number(state.customPrices[k]) > 0).length;
  }

  let toastTimer = null;
  function showToast(msg) {
    let el = document.getElementById("globalToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "globalToast";
      el.className = "toast-msg";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = "none"; }, 2000);
  }

  // 全站统一可点击价格胶囊：改一次，所有页面联动使用同一个价格
  function fmtPriceBtn(r, opts = {}) {
    const { showPlatform = false, labelPrefix = "", compact = false } = opts;
    const isCustom = r.priceInfo.isCustom;
    const devPrice = r.priceInfo.price;
    const hasPlat = r.platformCost > 0;
    const mainVal = (hasPlat && !showPlatform) ? fmtCny(r.totalCapex) : fmtCny(devPrice);
    const cls = `price-pill ${isCustom ? "is-custom" : ""}`;
    const tip = isCustom
      ? `已自定义统一价 ${fmtCny(devPrice)}（覆盖全新/二手模式），点此修改`
      : `当前${r.priceInfo.kind}价 ${fmtCny(devPrice)}，点此改价并全站同步`;
    const prefix = isCustom ? (compact ? "★" : "★ ") : labelPrefix;
    const subPlat = hasPlat
      ? `<span class="price-sub-plat num">+平台${fmtCny(r.platformCost)}=${fmtCny(r.totalCapex)}</span>`
      : "";
    return `<button type="button" class="${cls}" title="${tip}" onclick="event.stopPropagation();window.__openPriceEditor('${r.dev.slug}')">${prefix}${mainVal}<span class="edit-ico">✎</span></button>${showPlatform ? subPlat : ""}`;
  }

  // 计算单个币种在指定情景下的日收益(CNY)
  function coinRevCny(coinEntry, isGpu, prlForkStatus, scenario) {
    const baseUsd = coinEntry.rev || 0;
    const ticker = coinEntry.t;
    const rateKey = ticker.split("_")[0];
    const multLive = state.liveRatesMultiplier[rateKey] || 1;
    let factor = multLive;

    if (isGpu) {
      if (scenario === "fork_base") {
        if (ticker === "PRL" && prlForkStatus !== "whitelist") return { revCny: 0, disabled: true };
      } else if (scenario === "fork_squeeze50") {
        if (ticker === "PRL" && prlForkStatus !== "whitelist") return { revCny: 0, disabled: true };
        if (ticker !== "PRL") factor *= 0.5;
      } else if (scenario === "fork_squeeze80") {
        if (ticker === "PRL" && prlForkStatus !== "whitelist") return { revCny: 0, disabled: true };
        if (ticker !== "PRL") factor *= 0.2;
      } else if (scenario === "fork_wl_70" || scenario === "fork_wl_50" || scenario === "fork_wl_30") {
        if (ticker === "PRL") {
          if (prlForkStatus !== "whitelist") return { revCny: 0, disabled: true };
          factor *= scenario === "fork_wl_70" ? 1 / 0.7 : scenario === "fork_wl_50" ? 2.0 : 1 / 0.3;
        }
      } else if (scenario === "prl_down50") {
        if (ticker === "PRL") factor *= 0.5;
      } else if (scenario === "prl_up50") {
        if (ticker === "PRL") factor *= 1.5;
      }
    }
    return { revCny: baseUsd * getUsdCny() * factor, disabled: false };
  }

  function evaluateDevice(dev, isGpu, scenarioOverride) {
    const sc = scenarioOverride || state.scenario;
    const tier = getTier();
    const isIntegrated = !isGpu && (dev.vendor === "Apple" || dev.is_mobile);
    const overheadW = isGpu ? state.gpuOverheadW : (isIntegrated ? 0 : state.cpuOverheadW);
    const platformCost = isGpu ? state.gpuPlatformCost : (isIntegrated ? 0 : state.cpuPlatformCost);
    const priceInfo = getDevicePrice(dev);
    const totalCapex = priceInfo.price + platformCost;
    const atRisk = totalCapex * (1 - state.residualPct / 100);

    const evaluatedCoins = dev.coins.map((c) => {
      const { revCny, disabled } = coinRevCny(c, isGpu, dev.prl_fork, sc);
      const totalW = (c.p || 0) + overheadW;
      const elec = calcMonthlyElec(totalW, tier, state.baseKwh);
      const elecDay = state.elecEnabled ? elec.dailyCost : 0;
      const netDay = revCny - elecDay;
      return {
        ...c,
        disabled,
        totalW,
        revCny,
        elecDay,
        elecMonth: state.elecEnabled ? elec.marginal : 0,
        avgRate: elec.avgRate,
        hitTier: elec.hitTier,
        mineKwh: elec.mineKwh,
        netDay,
      };
    });

    const usable = evaluatedCoins.filter((x) => !x.disabled);
    const best = usable.length
      ? usable.reduce((a, b) => (b.netDay > a.netDay ? b : a))
      : evaluatedCoins[0];

    const paybackDays = best && best.netDay > 0 && atRisk > 0 ? atRisk / best.netDay : Infinity;
    const paybackGrossDays = best && best.revCny > 0 && atRisk > 0 ? atRisk / best.revCny : Infinity;
    const roiYearPct = best && totalCapex > 0 ? (best.netDay * 365 / totalCapex) * 100 : 0;
    const effPerKwh = best && best.totalW > 0 ? best.revCny / ((best.totalW * 24) / 1000) : 0;

    return {
      dev,
      isGpu,
      priceInfo,
      platformCost,
      totalCapex,
      atRisk,
      best,
      coins: evaluatedCoins,
      paybackDays,
      paybackGrossDays,
      roiYearPct,
      effPerKwh,
      netMonth: best ? best.netDay * 30 : 0,
      grossMonth: best ? best.revCny * 30 : 0,
      elecMonth: best ? best.elecMonth : 0,
    };
  }

  // 格式化
  function fmtCny(v, showSign = false) {
    if (v == null || !isFinite(v)) return "--";
    const sign = showSign ? (v > 0 ? "+" : v < 0 ? "-" : "") : v < 0 ? "-" : "";
    const abs = Math.abs(v);
    if (abs >= 1e8) return `${sign}¥${(abs / 1e8).toFixed(2)}亿`;
    if (abs >= 100000) return `${sign}¥${(abs / 10000).toFixed(1).replace(/\.0$/, "")}万`;
    if (abs >= 10000) return `${sign}¥${(abs / 10000).toFixed(2).replace(/\.?0+$/, "")}万`;
    if (abs >= 100) return `${sign}¥${abs.toFixed(0)}`;
    if (abs >= 10) return `${sign}¥${abs.toFixed(1)}`;
    return `${sign}¥${abs.toFixed(2)}`;
  }

  function fmtExactCny(v) {
    if (v == null || !isFinite(v)) return "--";
    return `¥${Math.round(v).toLocaleString("zh-CN")}`;
  }

  function fmtDays(d) {
    if (!isFinite(d) || d <= 0) return "无法回本";
    if (d > 3650) return `>${(d / 365).toFixed(1)}年`;
    if (d >= 365) return `${Math.round(d)}天 (${(d / 365).toFixed(1)}年)`;
    return `${Math.round(d)}天`;
  }

  function fmtMcap(v) {
    if (!v || v <= 0) return "未知/未收录";
    if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
    return `$${(v / 1e3).toFixed(0)}K`;
  }

  function fmtHash(h) {
    if (!h) return "--";
    const units = ["H/s", "KH/s", "MH/s", "GH/s", "TH/s", "PH/s", "EH/s", "ZH/s"];
    let idx = 0;
    let v = h;
    while (v >= 1000 && idx < units.length - 1) { v /= 1000; idx++; }
    return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[idx]}`;
  }

  function fmtPriceUsd(p) {
    if (p == null) return "--";
    if (p < 0.0001) return `$${p.toExponential(2)}`;
    if (p < 0.01) return `$${p.toFixed(5)}`;
    if (p < 1) return `$${p.toFixed(4)}`;
    if (p < 100) return `$${p.toFixed(2)}`;
    return `$${p.toFixed(0)}`;
  }

  function stars(score) {
    const full = Math.round(score);
    return "★".repeat(Math.min(5, full)) + "☆".repeat(Math.max(0, 5 - full));
  }

  function buildSparkSVG(series, color, fmtFn = null, fillAlpha = 0.16) {
    if (!series || series.length < 2) {
      return `<svg viewBox="0 0 180 52"><text x="90" y="30" text-anchor="middle" fill="#6b7a94" font-size="10">暂无历史序列</text></svg>`;
    }
    const vals = series.map((p) => p[1]);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || max * 0.1 || 1;
    const w = 180, h = 44, pad = 3;
    const pts = vals.map((v, i) => {
      const x = (i / (vals.length - 1)) * w;
      const y = pad + (1 - (v - min) / span) * (h - pad * 2);
      return [x.toFixed(1), y.toFixed(1)];
    });
    const dLine = "M" + pts.map((p) => p.join(",")).join(" L");
    const dArea = `${dLine} L${w},${h} L0,${h} Z`;
    const rangeHtml = fmtFn
      ? `<div class="spark-range num"><span>低 ${fmtFn(min)}</span><span>高 ${fmtFn(max)}</span></div>`
      : "";
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <path d="${dArea}" fill="${color}" fill-opacity="${fillAlpha}" />
      <path d="${dLine}" fill="none" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke" />
    </svg>${rangeHtml}`;
  }

  // 渲染快捷条
  function renderQuickbar() {
    document.querySelectorAll("[data-elec]").forEach((b) => {
      b.classList.toggle("active", (b.dataset.elec === "1") === state.elecEnabled);
    });
    document.querySelectorAll("[data-pmode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.pmode === state.priceMode);
    });
    const selTier = document.getElementById("quickTier");
    if (selTier) selTier.value = state.presetId;
    const selScen = document.getElementById("quickScenario");
    if (selScen) selScen.value = state.scenario;
    const selMin = document.getElementById("quickMinMonth");
    if (selMin) {
      const hasOpt = [...selMin.options].some((o) => Number(o.value) === Number(state.minGpuMonth));
      selMin.value = hasOpt ? String(state.minGpuMonth) : "0";
    }
    const btnEx = document.getElementById("btnExcludeFork");
    if (btnEx) {
      btnEx.classList.toggle("active", !!state.excludeForkInvalid);
      btnEx.textContent = state.excludeForkInvalid ? "✓ 已排除分叉失效卡" : "排除分叉失效卡";
    }
    const btnPm = document.getElementById("btnOpenPriceManager");
    if (btnPm) {
      const cnt = countCustomPrices();
      btnPm.classList.toggle("has-custom", cnt > 0);
      btnPm.textContent = cnt > 0 ? `✎ 改价 (${cnt})` : "✎ 改价";
    }

    const tag = document.getElementById("elecBadge");
    if (tag) {
      const t = getTier();
      tag.textContent = state.elecEnabled ? `${t.name.split("（")[0]}·基础${state.baseKwh}度` : "免费电/不计电费";
    }
  }

  // 切换 Tab
  function switchTab(tab, fromHash = false) {
    state.tab = tab;
    state.activeCoin = null;
    state.showForkPage = false;
    if (!fromHash && location.hash) {
      history.pushState(null, "", location.pathname + location.search);
    }
    saveState();
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === `page-${tab}`));
    document.querySelectorAll(".tab-btn, .bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    renderActiveTab();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openCoinDetail(ticker, fromHash = false) {
    if (!DATA.coins[ticker]) return;
    state.activeCoin = ticker;
    state.showForkPage = false;
    if (!fromHash) {
      location.hash = `coin/${encodeURIComponent(ticker)}`;
    }
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-coin-detail"));
    document.querySelectorAll(".tab-btn, .bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "coins"));
    renderQuickbar();
    renderCoinDetail(ticker);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openForkPage(fromHash = false) {
    state.activeCoin = null;
    state.showForkPage = true;
    if (!fromHash) {
      location.hash = "fork/prl";
    }
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-fork"));
    document.querySelectorAll(".tab-btn, .bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "coins"));
    renderQuickbar();
    renderForkPage();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderActiveTab() {
    renderQuickbar();
    if (state.showForkPage) { renderForkPage(); return; }
    if (state.activeCoin) { renderCoinDetail(state.activeCoin); return; }
    if (state.tab === "overview") renderOverview();
    else if (state.tab === "gpu") renderDevicePage(true);
    else if (state.tab === "cpu") renderDevicePage(false);
    else if (state.tab === "apple") renderApplePage();
    else if (state.tab === "coins") renderCoinsPage();
  }

  // 判断是否属于普通家庭可买可装的「家用级」硬件（排除纯矿卡、数据中心卡、服务器多路平台）
  function isHomeGrade(dev, isGpu) {
    const n = (dev.name || "").toUpperCase();
    if (isGpu) {
      return !/CMP\s|\bH100\b|\bH200\b|\bB100\b|\bB200\b|\bB300\b|\bA100\b|\bA800\b|\bL40|\bGB10\b|\bMI\d{3}|\bRTX PRO\b|6000 ADA|5000 ADA|4500 ADA|4000 ADA|\bT4\b|\bV100\b|\bP100\b|\bP40\b|TESLA|QUADRO|DGX/i.test(n);
    }
    return !/EPYC|THREADRIPPER PRO|XEON|BC-250/i.test(n);
  }

  // 全局回调：切换每百元收益榜口径
  window.__setRoiScope = (sc) => { state.roiScope = sc; saveState(); renderOverview(); };
  window.__setRoiType = (tp) => { state.roiType = tp; saveState(); renderOverview(); };

  // 判断一张评估后的 GPU 是否满足全局“最低月净收益”与“排除分叉失效卡”门槛
  function passGpuFilters(r) {
    if (state.excludeForkInvalid && r.dev.prl_fork !== "whitelist") return false;
    if (state.minGpuMonth > 0 && r.netMonth < state.minGpuMonth) return false;
    return true;
  }

  function renderRoiPer100Card() {
    let pool = [];
    if (state.roiType === "both" || state.roiType === "gpu") {
      pool.push(...DATA.gpus.map((g) => evaluateDevice(g, true, state.scenario)).filter(passGpuFilters));
    }
    if (state.roiType === "both" || state.roiType === "cpu") {
      pool.push(...DATA.cpus.map((c) => evaluateDevice(c, false, state.scenario)));
    }
    if (state.roiScope === "home") {
      pool = pool.filter((r) => isHomeGrade(r.dev, r.isGpu));
    }
    const ranked = pool
      .filter((r) => r.totalCapex > 0 && r.best)
      .map((r) => ({
        ...r,
        per100Day: (r.best.netDay / r.totalCapex) * 100,
        per100Month: (r.best.netDay * 30 / r.totalCapex) * 100,
        per100GrossDay: (r.best.revCny / r.totalCapex) * 100,
      }))
      .sort((a, b) => b.per100Day - a.per100Day);

    const maxPos = Math.max(...ranked.map((r) => Math.max(0, r.per100Day)), 0.1);
    return `<div class="card">
      <div class="card-title">
        <span>💰 每 ¥100 投入收益榜（全部 ${ranked.length} 款）</span>
        <small>${state.priceMode === 'used' ? '二手价' : '全新价'} · ${state.elecEnabled ? '扣阶梯电费' : '不计电费'}</small>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;align-items:center;">
        <div class="seg">
          <button class="${state.roiScope==='home'?'active':''}" onclick="window.__setRoiScope('home')">只考虑家用级</button>
          <button class="${state.roiScope==='all'?'active':''}" onclick="window.__setRoiScope('all')">全部硬件(含矿卡/服务器)</button>
        </div>
        <div class="seg">
          <button class="${state.roiType==='both'?'active':''}" onclick="window.__setRoiType('both')">GPU+CPU</button>
          <button class="${state.roiType==='gpu'?'active':''}" onclick="window.__setRoiType('gpu')">仅GPU</button>
          <button class="${state.roiType==='cpu'?'active':''}" onclick="window.__setRoiType('cpu')">仅CPU</button>
        </div>
      </div>
      <div class="mute" style="font-size:11px;margin-bottom:8px;">
        ${state.roiScope === 'home'
          ? '已剔除 CMP 纯矿卡、H100/B200/RTX PRO 等数据中心卡、EPYC/Xeon/Threadripper PRO 服务器平台。'
          : '包含 CMP 矿卡、EPYC 洋垃圾、H100/B200 等全部设备。'}
        ${state.minGpuMonth > 0 ? ` <b class="blue">· 已过滤 GPU 月净 &lt; ¥${state.minGpuMonth}</b>` : ''}
        ${state.excludeForkInvalid ? ` <b class="green">· 已排除 PRL 分叉失效卡</b>` : ''}
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        ${ranked.map((r, i) => {
          const cls = r.per100Day >= 0 ? "green" : "red";
          const wl = r.isGpu ? (r.dev.prl_fork === "whitelist" ? '<span class="badge badge-green">WL</span>' : '<span class="badge badge-red">排除</span>') : '<span class="badge badge-blue">CPU</span>';
          const srcTag = r.dev.p_src === "cn" ? "" : ' <span class="badge badge-mute">估算</span>';
          const pct = Math.max(0, Math.min(100, (r.per100Day / maxPos) * 100));
          return `<div style="background:var(--bg-elev);border:1px solid var(--border);border-radius:10px;padding:9px 11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div style="min-width:0;">
                <b style="font-size:13px;">#${i + 1} ${r.dev.name.replace("GeForce ", "")}</b> ${wl}${srcTag}
                <div class="mute num" style="font-size:10.5px;margin-top:2px;display:flex;align-items:center;flex-wrap:wrap;gap:4px;"><span>成本</span> ${fmtPriceBtn(r, { compact: true })}${r.platformCost > 0 ? `<span class="mute">(含平台${fmtCny(r.platformCost)}共${fmtCny(r.totalCapex)})</span>` : ''} <span>· <span class="blue">${fmtHash(r.best.h)}</span> · ${r.best.t}</span></div>
                <div class="mute num" style="font-size:10px;margin-top:1px;">月总收 <b style="color:var(--text);">${fmtCny(r.grossMonth)}</b> − 电费 ${state.elecEnabled ? fmtCny(r.elecMonth) : '免'} = <b class="${cls}">${fmtCny(r.netMonth, true)}</b></div>
              </div>
              <div style="text-align:right;flex-shrink:0;">
                <div class="num ${cls}" style="font-size:14.5px;font-weight:800;">${r.per100Day>=0?'+':''}¥${r.per100Day.toFixed(3)}<span style="font-size:10px;font-weight:500;">/百元/天</span></div>
                <div class="mute num" style="font-size:10.5px;">月 ${r.per100Month>=0?'+':''}¥${r.per100Month.toFixed(2)} · 年化 <b class="${cls}">${r.roiYearPct.toFixed(1)}%</b> · ${fmtDays(r.paybackDays).replace(/ \(.*\)/, '')}</div>
              </div>
            </div>
            <div style="height:4px;background:var(--card);border-radius:4px;margin-top:6px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${r.per100Day>=0?'var(--green)':'var(--red)'};"></div></div>
          </div>`;
        }).join("")}
      </div>
      <div class="mute" style="font-size:10.5px;margin-top:6px;">
        口径：每百元日净利 = (日净收益 ÷ 硬件含平台总成本) × 100。<b>高资本效率 ≠ 低风险</b>，排前面的老卡大多重度依赖 PRL，切换顶部情景可立刻看分叉后洗牌！
      </div>
    </div>`;
  }

  // ---------------- 总览页面 ----------------
  function renderOverview() {
    const gpusCur = DATA.gpus.map((g) => evaluateDevice(g, true, "current"));
    const gpusNowAll = DATA.gpus.map((g) => evaluateDevice(g, true, state.scenario));
    const gpusNow = gpusNowAll.filter(passGpuFilters);
    const cpusNow = DATA.cpus.map((c) => evaluateDevice(c, false, state.scenario));

    const profitableGpus = gpusNow.filter((x) => x.best && x.best.netDay > 0);
    const profitableCpus = cpusNow.filter((x) => x.best && x.best.netDay > 0);

    const bestGpu = [...gpusNow].filter((x) => isFinite(x.paybackDays) && x.priceInfo.price > 0)
      .sort((a, b) => a.paybackDays - b.paybackDays)[0];
    const bestCpu = [...cpusNow].filter((x) => isFinite(x.paybackDays) && x.priceInfo.price > 0)
      .sort((a, b) => a.paybackDays - b.paybackDays)[0];

    const tier = getTier();
    const fk = DATA.meta.prl_fork_summary;

    // 关键典型卡的分叉压力测试表
    const watchSlugs = [
      "nvidia-geforce-rtx-3080-ti",
      "nvidia-geforce-rtx-4070-laptop",
      "nvidia-geforce-rtx-5090d",
      "nvidia-geforce-rtx-5080",
      "nvidia-geforce-rtx-5070-ti",
      "nvidia-geforce-rtx-5070",
      "nvidia-geforce-rtx-4090",
      "nvidia-geforce-rtx-4070",
      "nvidia-geforce-rtx-3090",
      "nvidia-geforce-rtx-3080",
      "nvidia-geforce-rtx-3070",
      "nvidia-geforce-rtx-2080-ti",
      "nvidia-cmp-50hx",
      "amd-radeon-rx-7900-xtx",
    ];
    const watchRows = watchSlugs
      .map((s) => DATA.gpus.find((g) => g.slug === s))
      .filter(Boolean)
      .filter((g) => !state.excludeForkInvalid || g.prl_fork === "whitelist")
      .map((g) => {
        const c = evaluateDevice(g, true, "current");
        const f0 = evaluateDevice(g, true, "fork_base");
        const f50 = evaluateDevice(g, true, "fork_squeeze50");
        const f80 = evaluateDevice(g, true, "fork_squeeze80");
        return { g, c, f0, f50, f80 };
      });

    // 全部国内实调研正收益 GPU & CPU 净利条形图
    const topBars = [...gpusNow]
      .filter((x) => x.best && x.best.netDay > 0 && x.totalCapex > 0 && x.dev.p_src === "cn")
      .sort((a, b) => a.paybackDays - b.paybackDays);
    const maxRev = Math.max(...topBars.map((x) => x.best.revCny), 1);

    const topCpuBars = [...cpusNow]
      .filter((x) => x.best && x.best.netDay > 0 && x.totalCapex > 0 && x.dev.p_src === "cn")
      .sort((a, b) => a.paybackDays - b.paybackDays);
    const maxCpuRev = Math.max(...topCpuBars.map((x) => x.best.revCny), 0.5);

    const prlCoin = DATA.coins.PRL;
    const xmrCoin = DATA.coins.XMR;
    const cfxCoin = DATA.coins.CFX;
    const qtcCoin = DATA.coins.QTC;
    const d5090d = gpusNowAll.find((x) => x.dev.slug === "nvidia-geforce-rtx-5090d");
    const d5080 = gpusNowAll.find((x) => x.dev.slug === "nvidia-geforce-rtx-5080");
    const d5070ti = gpusNowAll.find((x) => x.dev.slug === "nvidia-geforce-rtx-5070-ti");
    const d5070 = gpusNowAll.find((x) => x.dev.slug === "nvidia-geforce-rtx-5070");
    const fmtBrief = (x, label) => x ? `${label}（${x.priceInfo.kind} ${fmtCny(x.priceInfo.price)}，回本 ${fmtDays(x.paybackDays)}）` : label;

    const el = document.getElementById("page-overview");
    const ovTab = state.overviewTab || "summary";
    const cnType = state.cnRankType || "gpu";
    const cnGpuHtml = topBars.length ? topBars.map((r) => {
      const gPct = Math.min(100, (r.best.revCny / maxRev) * 100);
      const nPct = Math.max(0, Math.min(100, (r.best.netDay / maxRev) * 100));
      return `<div class="bar-row">
        <div class="bar-head">
          <span class="bar-name">${r.dev.name.replace("GeForce ", "")} <span class="mute" style="font-size:10px;">${fmtHash(r.best.h)}</span> <span class="badge ${r.dev.prl_fork==='whitelist'?'badge-green':'badge-red'}" style="padding:1px 5px;font-size:9.5px;">${r.dev.prl_fork==='whitelist'?'WL':'排除'}</span></span>
          <span class="num" style="display:flex;align-items:center;gap:4px;flex-shrink:0;">${fmtPriceBtn(r, { compact: true })}<b class="green">${fmtCny(r.best.netDay)}/天</b> · ${fmtDays(r.paybackDays).replace(/ \(.*\)/, '')}</span>
        </div>
        <div class="bar-track" title="总收益 ${fmtCny(r.best.revCny)} / 净利 ${fmtCny(r.best.netDay)}">
          <div class="bar-fill" style="width:${nPct}%;background:var(--green);"></div>
          <div class="bar-fill" style="width:${Math.max(0, gPct - nPct)}%;background:rgba(239,68,68,0.45);"></div>
        </div>
      </div>`;
    }).join("") : '<div class="dim" style="font-size:12px;">当前电价与情景下没有正收益的国内调研显卡。</div>';

    const cnCpuHtml = topCpuBars.length ? topCpuBars.map((r) => {
      const gPct = Math.min(100, (r.best.revCny / maxCpuRev) * 100);
      const nPct = Math.max(0, Math.min(100, (r.best.netDay / maxCpuRev) * 100));
      return `<div class="bar-row">
        <div class="bar-head">
          <span class="bar-name">${r.dev.name} <span class="mute" style="font-size:10px;">${fmtHash(r.best.h)}</span></span>
          <span class="num" style="display:flex;align-items:center;gap:4px;flex-shrink:0;">${fmtPriceBtn(r, { compact: true })}<b class="green">${fmtCny(r.best.netDay)}/天</b> · ${fmtDays(r.paybackDays).replace(/ \(.*\)/, '')}</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${nPct}%;background:var(--accent);"></div>
          <div class="bar-fill" style="width:${Math.max(0, gPct - nPct)}%;background:rgba(239,68,68,0.45);"></div>
        </div>
      </div>`;
    }).join("") : '<div class="dim" style="font-size:12px;">当前电价下 CPU 挖矿几乎全线亏电费，可点「参数」调低平台功耗或电价对比。</div>';

    el.innerHTML = `
      <div class="grid-4" style="margin-bottom:10px;">
        <div class="kpi">
          <div class="kpi-label">当前情景 · 正收益 GPU</div>
          <div class="kpi-val num ${profitableGpus.length > 50 ? 'green' : 'amber'}">${profitableGpus.length}<span style="font-size:13px;font-weight:500;color:var(--text-mute)"> / ${DATA.gpus.length}</span></div>
          <div class="kpi-sub">${scenarioLabel(state.scenario)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">当前情景 · 正收益 CPU</div>
          <div class="kpi-val num ${profitableCpus.length > 30 ? 'green' : 'amber'}">${profitableCpus.length}<span style="font-size:13px;font-weight:500;color:var(--text-mute)"> / ${DATA.cpus.length}</span></div>
          <div class="kpi-sub">含平台功耗+${state.cpuOverheadW}W / 成本¥${state.cpuPlatformCost}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">最快回本 GPU（当前条件）</div>
          <div class="kpi-val num blue" style="font-size:17px;">${bestGpu ? fmtDays(bestGpu.paybackDays) : "无正收益"}</div>
          <div class="kpi-sub">${bestGpu ? `${bestGpu.dev.name} · ${bestGpu.best.t}` : "电费高于收益"}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">最快回本 CPU（当前条件）</div>
          <div class="kpi-val num purple" style="font-size:17px;">${bestCpu ? fmtDays(bestCpu.paybackDays) : "无正收益"}</div>
          <div class="kpi-sub">${bestCpu ? `${bestCpu.dev.name} · ${bestCpu.best.t}` : "电费高于收益"}</div>
        </div>
      </div>

      <div class="subtabs" role="tablist">
        <button class="subtab-btn ${ovTab==='summary'?'active':''}" onclick="window.__setOverviewTab('summary')">概览结论</button>
        <button class="subtab-btn ${ovTab==='stress'?'active':''}" onclick="window.__setOverviewTab('stress')">压力测试</button>
        <button class="subtab-btn ${ovTab==='roi100'?'active':''}" onclick="window.__setOverviewTab('roi100')">百元收益榜</button>
        <button class="subtab-btn ${ovTab==='cnrank'?'active':''}" onclick="window.__setOverviewTab('cnrank')">实调研排行</button>
      </div>

      ${ovTab === "summary" ? `
      <div class="alert alert-danger">
        <div class="alert-title">⚠️ PRL (Pearl) PIP-3 硬分叉高危预警</div>
        <div>
          当前 <b>${fk.gpu_count || DATA.gpus.length} 款 GPU 中有 ${fk.prl_top1_gpu_count} 款第一收益币种都是 PRL</b>，过去一年全网 84%~92% 的老 GPU 币种算力被 PRL 虹吸。<br/>
          PRL 正推进 <b>${fk.proposal}</b>（${fk.status}，团队预估窗口：<b>${fk.target_window}</b>）。草案白名单<b>仅限 ${fk.whitelist_arch}（${fk.whitelisted_gpu_count} 款）</b>，其余 <b>${fk.excluded_gpu_count} 款（含 RTX 40/30/20、CMP、AMD/Intel）将被排除</b>！
        </div>
        <div class="alert-tags">
          <span class="badge badge-red">PRL 近30天 ${prlCoin.chg_30d}% / 回撤 ${prlCoin.mdd_30d}%</span>
          <span class="badge badge-purple">PRL 214天算力暴涨 ${prlCoin.net_growth_x}x</span>
          <span class="badge badge-amber">若老卡踩踏回流，老币收益恐再跌 50%~80%</span>
        </div>
        <div style="margin-top:9px;display:flex;flex-wrap:wrap;gap:6px;">
          <button class="btn btn-sm ${state.scenario === 'current' ? 'btn-primary' : ''}" onclick="window.__setScenario('current')">现状</button>
          <button class="btn btn-sm ${state.scenario === 'fork_base' ? 'btn-amber' : ''}" onclick="window.__setScenario('fork_base')">模拟分叉·切次优币</button>
          <button class="btn btn-sm ${state.scenario === 'fork_squeeze50' ? 'btn-amber' : ''}" onclick="window.__setScenario('fork_squeeze50')">分叉+挤兑(-50%)</button>
          <button class="btn btn-sm ${state.scenario === 'fork_squeeze80' ? 'btn-amber' : ''}" onclick="window.__setScenario('fork_squeeze80')">极端踩踏(-80%)</button>
          <button class="btn btn-sm ${state.scenario === 'fork_wl_50' ? 'btn-primary' : ''}" onclick="window.__setScenario('fork_wl_50')">50系红利(算力腰斩×2)</button>
          <button class="btn btn-sm btn-primary" onclick="window.__openForkPage()">📖 硬分叉强解释 & 5070红利推演 →</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>核心结论：为什么现在“看起来赚钱”暗藏陷阱？</span>
          <small>${state.elecEnabled ? `${tier.name} · 基础${state.baseKwh}度/月` : "不计电费"}</small>
        </div>
        <div style="font-size:12.5px;color:var(--text-dim);line-height:1.7;">
          <p style="margin:0 0 6px;"><b class="red">1. 中国居民阶梯电价杀伤力极强：</b>一台 300W 显卡24小时运行，每月耗电约 <b>216 度</b>。若家庭日常已用 ${state.baseKwh} 度，挖矿用电几乎全部落在第二档（¥${tier.t2}/度）甚至第三档（¥${tier.t3}/度），远高于一档价。</p>
          <p style="margin:0 0 6px;"><b class="amber">2. “回本神卡”高度依赖 PRL：</b>CMP 50HX/90HX、RTX 2080 Ti、RTX 3070/3080 看似回本只要 100~300 天，但它们全在 PIP-3 白名单外。一旦硬分叉落地，切到 QTC/CFX/XEL 后收益骤降；且老币一年来算力已流失 84%~92%，回流踩踏会导致大部分老卡瞬间变“电费负资产”。</p>
          <p style="margin:0 0 6px;"><b class="blue">3. 白名单新卡也不等于稳赚：</b>按当前生效价计算，${fmtBrief(d5090d, 'RTX 5090 D')}、${fmtBrief(d5080, 'RTX 5080')}、${fmtBrief(d5070ti, 'RTX 5070 Ti')}、${fmtBrief(d5070, 'RTX 5070')}——虽在白名单内，但受 2026 年显存涨价影响硬件成本高企，静态回本仍远慢于显卡折旧与币价波动。（点顶部「<b>✎ 改价</b>」可按你的渠道价一次改完、全站联动。）</p>
          <p style="margin:0;"><b class="green">4. CPU（XMR）反而是最稳锚点，但绝对收益极低：</b>门罗币 XMR 市值 $${(xmrCoin.market_cap_usd/1e9).toFixed(1)}B、全年全网算力 <b>${xmrCoin.net_growth_x}x</b> 几乎不变，是全场最稳的 PoW 币种；但单颗家用 Ryzen 9 日净利仅几毛到几元。<b>Apple M 系列（含 2026-11 新上的 M6）</b>能效全球顶尖（200+ H/s/W），但整机太贵、静态回本普遍 28~100+ 年 → <a href="javascript:void(0)" onclick="window.__switchTab('apple')" style="color:var(--accent);font-weight:700;">查看 ${APPLE_SVG} M系列/M6 专项对比</a>。</p>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>核心币种风险对比速览</span><small>30天波动与1年算力变化</small></div>
        <div class="scen-table-wrap">
          <table class="scen-table" style="min-width:520px;">
            <thead>
              <tr><th>币种</th><th>市值</th><th>30天涨跌</th><th>年化波动</th><th>30天回撤</th><th>算力变化</th><th>风险</th></tr>
            </thead>
            <tbody>
              ${[prlCoin, qtcCoin, cfxCoin, DATA.coins.XEL, DATA.coins.RVN, DATA.coins.ERG, xmrCoin].filter(Boolean).map((c) => `
                <tr>
                  <td><b>${c.ticker}</b> <span class="mute" style="font-size:10.5px;">${c.role}</span></td>
                  <td class="num">${fmtMcap(c.market_cap_usd)}</td>
                  <td class="num ${(c.chg_30d||0)>=0?'green':'red'}">${c.chg_30d!=null ? (c.chg_30d>0?'+':'')+c.chg_30d+'%' : '--'}</td>
                  <td class="num">${c.ann_vol!=null ? c.ann_vol+'%' : '--'}</td>
                  <td class="num red">${c.mdd_30d!=null ? c.mdd_30d+'%' : '--'}</td>
                  <td class="num ${c.net_growth_x>2?'amber':c.net_growth_x<0.5?'red':'green'}">${c.net_growth_x!=null ? c.net_growth_x+'x' : '--'}</td>
                  <td><span class="badge ${c.risk_score>=4.5?'badge-red':c.risk_score>=3.5?'badge-amber':'badge-green'}">${c.risk_label}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <div style="margin-top:8px;text-align:right;">
          <button class="btn btn-sm btn-primary" onclick="window.__switchTab('coins')">查看全部 16 个币种历史曲线 →</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>全站数据来源总表（透明可追溯）</span><small>点击任意硬件卡片可看单卡出处</small></div>
        <div style="font-size:11.5px;color:var(--text-dim);line-height:1.7;">
          <div>• <b>163 款 GPU 算力/功耗：</b><a href="https://pool.kryptex.com/device/gpu" target="_blank" rel="noopener" style="color:var(--accent);">Kryptex Pool GPU API</a>（2026-12-19 快照）</div>
          <div>• <b>127 颗桌面/服务器/M1-M5 CPU：</b><a href="https://pool.kryptex.com/device/cpu" target="_blank" rel="noopener" style="color:var(--accent);">Kryptex Pool CPU API</a></div>
          <div>• <b>12 颗移动/AI APU + M5 Max：</b><a href="https://xmrig.com/benchmark" target="_blank" rel="noopener" style="color:var(--accent);">XMRig 官方基准库</a> 实测区间中值</div>
          <div>• <b>Apple M6 (10/12 核)：</b>尚无大规模 XMRig 实测，基于 M4→M5(+16%) 与 2nm N2 外推（显式标「理论推算」）</div>
          <div>• <b>国内价格标签「国内实调研」：</b>42 款主流 GPU + 54 颗主流/移动/Apple CPU 来自 2026-12 国内电商、闲鱼及国行官网公开区间；其余标「换算估算」= Kryptex 美元参考价 × 6.706</div>
          <div>• <b>单/双/多通道及调试参数：</b><a href="https://xmrig.com/docs/miner/randomx-optimization-guide" target="_blank" rel="noopener" style="color:var(--accent);">XMRig 官方优化文档</a>（Kryptex 原库无单双通道字段）</div>
          <div>• <b>币种历史与 PRL 硬分叉：</b>Kryptex <code>price/chart</code> &amp; <code>net/stats</code> + CoinGecko/CoinGlass/Binance/HeroMiners/PIP-3 &amp; PR #528</div>
        </div>
      </div>
      ` : ""}

      ${ovTab === "stress" ? `
      <div class="card">
        <div class="card-title">
          <span>主流显卡 PRL 分叉压力测试（日净收益对比）</span>
          <small>${state.priceMode === 'used' ? '按二手价' : '按全新价'} · ${state.elecEnabled ? '扣阶梯电费' : '不计电费'}</small>
        </div>
        <div class="scen-table-wrap">
          <table class="scen-table">
            <thead>
              <tr>
                <th>显卡（架构 / 状态）</th>
                <th>算力</th>
                <th>参考价</th>
                <th>现状</th>
                <th>分叉·次优币</th>
                <th>挤兑 -50%</th>
                <th>踩踏 -80%</th>
                <th>现状回本</th>
              </tr>
            </thead>
            <tbody>
              ${watchRows.map(({ g, c, f0, f50, f80 }) => {
                const wl = g.prl_fork === "whitelist";
                const cell = (r) => `<td class="num ${r.best.netDay >= 0 ? 'green' : 'red'}">${fmtCny(r.best.netDay, true)}<div style="font-size:9.5px;color:var(--text-mute)">${r.best.t}</div></td>`;
                return `<tr>
                  <td>
                    <b>${g.name.replace("GeForce ", "")}</b> ${MY_RIG_SLUGS.has(g.slug) ? '<span class="badge badge-purple">我的设备</span>' : ''}
                    <div>${wl ? '<span class="badge badge-green">白名单内</span>' : '<span class="badge badge-red">将排除</span>'} <span class="mute" style="font-size:10px;">${g.arch.split("-")[0]}</span></div>
                  </td>
                  <td class="num blue" style="font-weight:600;">${fmtHash(c.best.h)}<div style="font-size:9.5px;color:var(--text-mute)">${c.best.t}</div></td>
                  <td class="num">${fmtPriceBtn(c, { showPlatform: true })}</td>
                  ${cell(c)}
                  ${cell(f0)}
                  ${cell(f50)}
                  ${cell(f80)}
                  <td class="num ${isFinite(c.paybackDays) && c.paybackDays < 500 ? 'amber' : 'dim'}">${fmtDays(c.paybackDays)}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
      ` : ""}

      ${ovTab === "roi100" ? renderRoiPer100Card() : ""}

      ${ovTab === "cnrank" ? `
      <div class="card">
        <div class="card-title">
          <span>国内实调研 · 全部正收益排行（${cnType === 'gpu' ? topBars.length : topCpuBars.length} 款）</span>
          <small>${cnType === 'gpu' ? '毛利 / 净利' : '含平台¥' + state.cpuPlatformCost}</small>
        </div>
        <div class="seg" style="margin-bottom:10px;">
          <button class="${cnType==='gpu'?'active':''}" onclick="window.__setCnRankType('gpu')">GPU（${topBars.length} 款）</button>
          <button class="${cnType==='cpu'?'active':''}" onclick="window.__setCnRankType('cpu')">CPU（${topCpuBars.length} 款）</button>
        </div>
        ${cnType === 'gpu' ? cnGpuHtml : cnCpuHtml}
        <div class="mute" style="font-size:10.5px;margin-top:6px;">
          ${cnType === 'gpu' ? '绿色=净利，红色半透明部分=被电费吃掉的收益。' : '多数 CPU 挖 XMR 日净利仅几毛~几元，建议仅用闲置设备。'}
        </div>
      </div>
      ` : ""}
    `;
  }

  // ---------------- GPU / CPU 列表页面 ----------------
  function renderDevicePage(isGpu) {
    const rawList = isGpu ? DATA.gpus : DATA.cpus;
    const search = (isGpu ? state.gpuSearch : state.cpuSearch).trim().toLowerCase();
    const filter = isGpu ? state.gpuFilter : state.cpuFilter;
    const sort = isGpu ? state.gpuSort : state.cpuSort;
    const limit = isGpu ? state.gpuLimit : state.cpuLimit;

    let items = rawList.map((d) => evaluateDevice(d, isGpu));
    if (isGpu) {
      items = items.filter(passGpuFilters);
    }

    if (search) {
      items = items.filter((r) =>
        r.dev.name.toLowerCase().includes(search) ||
        r.dev.vendor.toLowerCase().includes(search) ||
        (r.dev.arch || "").toLowerCase().includes(search) ||
        (r.best?.t || "").toLowerCase().includes(search)
      );
    }

    items = items.filter((r) => {
      if (filter === "all") return true;
      if (filter === "cn") return r.dev.p_src === "cn";
      if (filter === "profit") return r.best && r.best.netDay > 0;
      if (isGpu) {
        const n = r.dev.name.toUpperCase();
        if (filter === "mine") return MY_RIG_SLUGS.has(r.dev.slug);
        if (filter === "whitelist") return r.dev.prl_fork === "whitelist";
        if (filter === "excluded") return r.dev.prl_fork === "excluded";
        if (filter === "rtx50") return n.includes("5090") || n.includes("5080") || n.includes("5070") || n.includes("5060") || n.includes("5050") || n.includes("PRO 6000") || n.includes("PRO 5000");
        if (filter === "rtx40") return n.includes("4090") || n.includes("4080") || n.includes("4070") || n.includes("4060");
        if (filter === "rtx30") return n.includes("3090") || n.includes("3080") || n.includes("3070") || n.includes("3060");
        if (filter === "cmp") return n.includes("CMP");
        if (filter === "amd") return r.dev.vendor === "AMD";
      } else {
        const n = r.dev.name.toUpperCase();
        if (filter === "ryzen") return n.includes("RYZEN");
        if (filter === "epyc") return n.includes("EPYC");
        if (filter === "intel") return r.dev.vendor === "Intel";
        if (filter === "apple") return r.dev.vendor === "Apple";
        if (filter === "mobile") return !!r.dev.is_mobile || /HX|HS|BC-250/i.test(n);
      }
      return true;
    });

    items.sort((a, b) => {
      if (sort === "payback") {
        const pa = isFinite(a.paybackDays) ? a.paybackDays : 999999;
        const pb = isFinite(b.paybackDays) ? b.paybackDays : 999999;
        return pa - pb || b.best.netDay - a.best.netDay;
      }
      if (sort === "netDay") return b.best.netDay - a.best.netDay;
      if (sort === "grossDay") return b.best.revCny - a.best.revCny;
      if (sort === "roiYear") return b.roiYearPct - a.roiYearPct;
      if (sort === "price") return (a.totalCapex || 9999999) - (b.totalCapex || 9999999);
      if (sort === "eff") return b.effPerKwh - a.effPerKwh;
      return 0;
    });

    const pageId = isGpu ? "page-gpu" : "page-cpu";
    const chips = isGpu
      ? [
          ["all", `全部 (${DATA.gpus.length})`],
          ["mine", "★ 我的设备(2)"],
          ["cn", "国内实调研价"],
          ["profit", "仅正收益"],
          ["whitelist", "PRL白名单"],
          ["excluded", "将被排除"],
          ["rtx50", "RTX 50"],
          ["rtx40", "RTX 40"],
          ["rtx30", "RTX 30"],
          ["cmp", "CMP矿卡"],
          ["amd", "AMD"],
        ]
      : [
          ["all", `全部 (${DATA.cpus.length})`],
          ["cn", "国内实调研价"],
          ["profit", "仅正收益"],
          ["apple", "Apple M"],
          ["mobile", "📱 移动端/AI"],
          ["ryzen", "Ryzen"],
          ["epyc", "EPYC"],
          ["intel", "Intel"],
        ];

    const shown = items.slice(0, limit);
    const kind = isGpu ? "gpu" : "cpu";

    const listHtml = shown.length
      ? shown.map((r) => renderDeviceCard(r, isGpu)).join("")
      : `<div class="card dim" style="text-align:center;padding:28px;">没有匹配的${isGpu ? "显卡" : "CPU"}，换个筛选条件试试。</div>`;

    document.getElementById(pageId).innerHTML = `
      ${!isGpu ? `<div class="alert alert-info">
        <div class="alert-title">💡 CPU 成本口径 & 单/双通道实测差距总览</div>
        <div style="margin-bottom:6px;">
          PC 桌面/服务器 CPU 已计入平台功耗 <b>+${state.cpuOverheadW}W</b> 与主板/内存/散热分摊 <b>¥${state.cpuPlatformCost}</b>；<b>Apple M 系列与补录移动端/AI 迷你主机</b>按整机口径计。
        </div>
        <div style="padding:7px 9px;background:rgba(10,13,18,0.45);border-radius:8px;font-size:11.5px;line-height:1.6;">
          <b class="amber">实测影响速查（注：Kryptex 原库无单双条字段，以下基于 XMRig 官方文档与实测基准）：</b><br/>
          • <b>单条 vs 双条内存（Ryzen/Intel）：</b>单通道 DDR4 上限仅 ~4-6 KH/s，单条比双条暴跌 <b class="red">30% ~ 50%</b>！<br/>
          • <b>EPYC 多通道不满：</b>8/12 通道只插 1~2 条直接掉 <b class="red">50% ~ 70%+</b>！<br/>
          • <b>XMRig 必开调试：</b>Huge Pages <b>+20~30%</b> ｜ MSR Mod <b>+5~15%</b> ｜ Linux 1GB Pages <b>+1~3%</b> ｜ PBO 负压限功耗可降耗 <b>20%+</b>（点开任意 CPU 卡片看该型号专属方案）。
        </div>
      </div>` : ""}
      <div class="filter-bar">
        <div class="search-row">
          <input class="input" id="search-${kind}" placeholder="搜索型号/架构/币种，如 ${isGpu ? '4090 / 5080 / 3070 / QTC' : '7950X / 7K62 / 5950X'}..." value="${(isGpu ? state.gpuSearch : state.cpuSearch).replace(/"/g, '&quot;')}" />
          <select class="select-sm" id="sort-${kind}">
            <option value="payback" ${sort === 'payback' ? 'selected' : ''}>回本最快</option>
            <option value="netDay" ${sort === 'netDay' ? 'selected' : ''}>日净利最高</option>
            <option value="grossDay" ${sort === 'grossDay' ? 'selected' : ''}>毛收益最高</option>
            <option value="roiYear" ${sort === 'roiYear' ? 'selected' : ''}>年化ROI最高</option>
            <option value="eff" ${sort === 'eff' ? 'selected' : ''}>每度电产值</option>
            <option value="price" ${sort === 'price' ? 'selected' : ''}>总成本最低</option>
          </select>
        </div>
        <div class="chip-row">
          ${chips.map(([val, label]) => `<button class="chip ${filter === val ? 'active' : ''}" data-chip-${kind}="${val}">${label}</button>`).join("")}
        </div>
      </div>
      <div class="mute" style="font-size:11.5px;margin-bottom:8px;">
        共 <b>${items.length}</b> 款 · 情景：<b>${scenarioLabel(state.scenario)}</b>${isGpu && state.minGpuMonth > 0 ? ` · <b>月净≥¥${state.minGpuMonth}</b>` : ''}${isGpu && state.excludeForkInvalid ? ` · <b class="green">仅白名单</b>` : ''} · 点任意卡片展开全部币种与改价
      </div>
      <div class="dev-list">${listHtml}</div>
      ${items.length > limit ? `<button class="show-more-btn" id="more-${kind}">展开更多（剩余 ${items.length - limit} 款）</button>` : ""}
    `;

    // 绑定事件
    const sEl = document.getElementById(`search-${kind}`);
    sEl.addEventListener("input", (e) => {
      if (isGpu) { state.gpuSearch = e.target.value; state.gpuLimit = 500; }
      else { state.cpuSearch = e.target.value; state.cpuLimit = 500; }
      renderDevicePage(isGpu);
      const ns = document.getElementById(`search-${kind}`);
      ns.focus();
      ns.setSelectionRange(ns.value.length, ns.value.length);
    });
    document.getElementById(`sort-${kind}`).addEventListener("change", (e) => {
      if (isGpu) state.gpuSort = e.target.value; else state.cpuSort = e.target.value;
      saveState();
      renderDevicePage(isGpu);
    });
    document.querySelectorAll(`[data-chip-${kind}]`).forEach((b) => {
      b.addEventListener("click", () => {
        if (isGpu) { state.gpuFilter = b.dataset.chipGpu; state.gpuLimit = 500; }
        else { state.cpuFilter = b.dataset.chipCpu; state.cpuLimit = 500; }
        saveState();
        renderDevicePage(isGpu);
      });
    });
    const moreBtn = document.getElementById(`more-${kind}`);
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        if (isGpu) state.gpuLimit += 50; else state.cpuLimit += 50;
        renderDevicePage(isGpu);
      });
    }
  }

  function renderDeviceCard(r, isGpu) {
    const d = r.dev;
    const b = r.best;
    const loss = b.netDay < 0;
    const myBadge = isGpu && MY_RIG_SLUGS.has(d.slug) ? `<span class="badge badge-purple">★ 我的设备</span>` : "";
    const prlBadge = isGpu
      ? `${myBadge}${myBadge ? ' ' : ''}${d.prl_fork === "whitelist"
        ? `<span class="badge badge-green">PRL白名单</span>`
        : `<span class="badge badge-red">PRL排除</span>`}`
      : `<span class="badge badge-blue">${d.cores || '?'}核/${d.threads || '?'}线程</span>${d.data_tag ? ` <span class="badge badge-purple">${d.data_tag}</span>` : d.vendor==='Apple' ? ' <span class="badge badge-mute">整机口径</span>' : ''}`;
    const priceSrcBadge = r.priceInfo.isCustom
      ? `<span class="badge badge-purple">自定义价</span>`
      : d.p_src === "cn"
        ? `<span class="badge badge-amber">国内实调研</span>`
        : `<span class="badge badge-mute">换算估算</span>`;

    const cRows = r.coins.map((c) => {
      const isAct = c.t === b.t && !c.disabled;
      return `<tr class="${isAct ? 'active-coin' : ''} ${c.disabled ? 'disabled-coin' : ''}">
        <td><b>${c.t}</b> <span class="mute">${c.a}</span></td>
        <td class="num">${fmtHash(c.h)}</td>
        <td class="num">${c.p}W</td>
        <td class="num">${fmtCny(c.revCny)}</td>
        <td class="num ${c.netDay >= 0 ? 'green' : 'red'}"><b>${c.disabled ? '排除' : fmtCny(c.netDay, true)}</b></td>
      </tr>`;
    }).join("");

    // 计算该卡在“现状 vs 扣电费 vs 分叉”三个对比点（GPU专属）
    let forkNote = "";
    if (isGpu) {
      const cur = evaluateDevice(d, true, "current");
      const fb = evaluateDevice(d, true, "fork_base");
      const f50 = evaluateDevice(d, true, "fork_squeeze50");
      forkNote = `<div class="detail-grid" style="grid-template-columns:repeat(3,1fr);">
        <div class="mini-stat"><span class="mute">分叉前现状</span><b class="num ${cur.best.netDay>=0?'green':'red'}">${fmtCny(cur.best.netDay,true)}/天</b><span class="mute">${cur.best.t}</span></div>
        <div class="mini-stat"><span class="mute">分叉切次优币</span><b class="num ${fb.best.netDay>=0?'green':'red'}">${fmtCny(fb.best.netDay,true)}/天</b><span class="mute">${fb.best.t}</span></div>
        <div class="mini-stat"><span class="mute">挤兑 -50%</span><b class="num ${f50.best.netDay>=0?'green':'red'}">${fmtCny(f50.best.netDay,true)}/天</b><span class="mute">${f50.best.t}</span></div>
      </div>`;
    }

    return `<div class="dev-card ${loss ? 'loss' : ''}" id="dc-${d.slug}">
      <div class="dev-card-head" onclick="this.parentElement.classList.toggle('open')">
        <div class="dev-top">
          <div class="dev-name-wrap">
            <div class="dev-name">${d.name} ${prlBadge}</div>
            <div class="dev-meta">
              <span>${d.vendor}</span>
              ${isGpu ? `<span>${d.vram ? d.vram + 'GB' : ''} ${d.arch ? '· ' + d.arch : ''}</span>` : `<span>${d.l3 ? 'L3 ' + d.l3 : ''} ${d.socket ? '· ' + d.socket : ''}</span>`}
              ${priceSrcBadge}
            </div>
          </div>
          <div class="dev-profit-box">
            <div class="dev-profit-main num ${b.netDay >= 0 ? 'green' : 'red'}">${fmtCny(b.netDay, true)}<span style="font-size:10.5px;font-weight:500;">/天</span></div>
            <div class="dev-profit-sub num"><b class="blue">${fmtHash(b.h)}</b> · ${b.t} · 毛 ${fmtCny(b.revCny)}</div>
          </div>
        </div>
        <div class="dev-metrics">
          <div class="dm-item">
            <div class="dm-label">${r.priceInfo.isCustom ? '★ 自定统一价' : r.priceInfo.kind + '价'}${r.platformCost > 0 ? '/总成本' : ''}</div>
            <div class="dm-val num">${fmtPriceBtn(r, { showPlatform: true })}</div>
          </div>
          <div class="dm-item">
            <div class="dm-label">月总收入(毛)</div>
            <div class="dm-val num blue">${fmtCny(r.grossMonth)}</div>
            <div style="font-size:9.5px;color:var(--text-mute);" class="num">${b.totalW}W·电${state.elecEnabled ? fmtCny(b.elecMonth) : '免'}</div>
          </div>
          <div class="dm-item">
            <div class="dm-label">月净收益</div>
            <div class="dm-val num ${r.netMonth >= 0 ? 'green' : 'red'}">${fmtCny(r.netMonth, true)}</div>
            <div style="font-size:9.5px;color:var(--text-mute);" class="num">年化${r.roiYearPct.toFixed(0)}%</div>
          </div>
          <div class="dm-item">
            <div class="dm-label">静态回本</div>
            <div class="dm-val num ${isFinite(r.paybackDays) && r.paybackDays <= 365 ? 'green' : isFinite(r.paybackDays) && r.paybackDays <= 730 ? 'amber' : 'red'}">${fmtDays(r.paybackDays).replace(/ \(.*\)/, '')}</div>
          </div>
        </div>
      </div>
      <div class="dev-detail">
        <div class="price-editor">
          <span>自定义统一价 (¥):</span>
          <input type="number" min="1" step="50" value="${state.customPrices[d.slug] ?? r.priceInfo.price}" data-pinput="${d.slug}" onkeydown="if(event.key==='Enter'){const b=this.parentElement.querySelector('.btn-primary');if(b)b.click();}" />
          <button class="btn btn-sm btn-primary" onclick="window.__setCustomPrice('${d.slug}', this)">全站应用</button>
          <button class="btn btn-sm" onclick="window.__openPriceEditor('${d.slug}')">弹窗改</button>
          ${r.priceInfo.isCustom ? `<button class="btn btn-sm" onclick="window.__clearCustomPrice('${d.slug}')">恢复默认</button>` : ""}
          <span class="mute" style="width:100%;font-size:11px;">一次修改即覆盖全新/二手模式并同步全站所有榜单、表格与推演。参考：${d.p_note}（全新 ${d.p_new ? fmtCny(d.p_new) : '无/停产'} / 二手 ${d.p_used ? fmtCny(d.p_used) : '无'}）</span>
        </div>
        <div class="detail-grid" style="grid-template-columns:repeat(3,1fr);">
          <div class="mini-stat"><span class="mute">月总收入 (毛)</span><b class="num blue">${fmtCny(r.grossMonth)}</b><span class="mute num">日 ${fmtCny(b.revCny)}</span></div>
          <div class="mini-stat"><span class="mute">月电费支出</span><b class="num amber">${state.elecEnabled ? fmtCny(b.elecMonth) : '¥0 (免)'}</b><span class="mute num">${b.totalW}W</span></div>
          <div class="mini-stat"><span class="mute">月净收益</span><b class="num ${r.netMonth>=0?'green':'red'}">${fmtCny(r.netMonth, true)}</b><span class="mute num">日 ${fmtCny(b.netDay, true)}</span></div>
        </div>
        <div class="detail-grid">
          <div class="mini-stat"><span class="mute">含电费 / 不含电费回本</span><b class="num">${fmtDays(r.paybackDays)} / ${fmtDays(r.paybackGrossDays)}</b></div>
          <div class="mini-stat"><span class="mute">边际电价（第${b.hitTier}档）</span><b class="num">${state.elecEnabled ? '¥' + b.avgRate.toFixed(3) + '/度 · ' + b.mineKwh.toFixed(0) + '度/月' : '未计电费'}</b></div>
          <div class="mini-stat"><span class="mute">静态年化 ROI</span><b class="num ${r.roiYearPct>=0?'green':'red'}">${r.roiYearPct.toFixed(1)}%</b></div>
          <div class="mini-stat"><span class="mute">每度电产值（毛收）</span><b class="num blue">¥${r.effPerKwh.toFixed(2)} / 度</b></div>
        </div>
        ${forkNote}
        ${!isGpu ? (() => {
          const tg = getCpuTuningGuide(d);
          return `<div class="mini-stat" style="margin-bottom:10px;border-color:rgba(59,130,246,0.35);background:rgba(59,130,246,0.06);line-height:1.65;font-size:11.5px;">
            <span class="blue" style="font-weight:700;display:block;margin-bottom:4px;">⚙ 该 CPU 内存通道实测影响 & 超频/调试方案</span>
            <div class="tune-inline"><b>• 内存通道（${tg.ramTitle}）：</b>${tg.ramDrop}</div>
            <div class="tune-inline"><b>• 线程与三缓：</b>${tg.thrHint}</div>
            <div class="tune-inline"><b>• 内存频率/时序：</b>${tg.memTune}</div>
            <div class="tune-inline"><b>• 降压 / 超频策略：</b>${tg.ocTune}</div>
            <div class="tune-inline"><b>• XMRig 系统调试：</b>${tg.xmrigTune}</div>
          </div>`;
        })() : ""}
        <div style="overflow-x:auto;">
          <table class="coin-table">
            <thead><tr><th>币种 / 算法</th><th>算力</th><th>卡功耗</th><th>日毛收</th><th>日净利</th></tr></thead>
            <tbody>${cRows}</tbody>
          </table>
        </div>
        ${getDataSourcesHtml(d, isGpu)}
      </div>
    </div>`;
  }

  // ---------------- Apple M 系列 / M6 专项页面 ----------------
  function renderApplePage() {
    const appleAll = DATA.cpus.filter((c) => c.vendor === "Apple").map((c) => evaluateDevice(c, false));
    appleAll.sort((a, b) => {
      const ha = a.dev.coins.find((x) => x.t === "XMR")?.h || 0;
      const hb = b.dev.coins.find((x) => x.t === "XMR")?.h || 0;
      return hb - ha;
    });

    const refSlugs = ["ryzen-5-3600", "ryzen-9-5950x", "ryzen-9-7945hx", "ryzen-9-9955hx", "ryzen-9-9950x", "epyc-7k62", "epyc-7742"];
    const refPc = refSlugs.map((s) => DATA.cpus.find((c) => c.slug === s)).filter(Boolean).map((c) => evaluateDevice(c, false));

    const m6_12 = appleAll.find((r) => r.dev.slug === "apple-m6-12c");
    const m6_10 = appleAll.find((r) => r.dev.slug === "apple-m6-10c");
    const m4_base = appleAll.find((r) => r.dev.slug === "apple-m4");
    const m3_ultra = appleAll.find((r) => r.dev.slug === "apple-m3-ultra");
    const r5_3600 = refPc.find((r) => r.dev.slug === "ryzen-5-3600");
    const epyc_7k62 = refPc.find((r) => r.dev.slug === "epyc-7k62");
    const cmp50 = DATA.gpus.find((g) => g.slug === "nvidia-cmp-50hx");
    const cmp50Ev = cmp50 ? evaluateDevice(cmp50, true, "current") : null;
    const r5Xmr = r5_3600 ? (r5_3600.coins.find((x) => x.t === "XMR")?.h || 0) : 0;
    const m6Xmr = m6_12 ? (m6_12.coins.find((x) => x.t === "XMR")?.h || 0) : 0;
    const m6VsR5Pct = (r5Xmr > 0 && m6Xmr > 0) ? Math.round((m6Xmr / r5Xmr) * 100) : null;

    // 能效榜（H/s/W） & 绝对算力榜（KH/s）：Apple vs PC 桌面/服务器/移动
    const effCompare = [...appleAll.filter((r) => ["apple-m6-10c", "apple-m6-12c", "apple-m4", "apple-m5", "apple-m4-pro", "apple-m2-ultra", "apple-m3-ultra"].includes(r.dev.slug)), ...refPc]
      .map((r) => {
        const xmr = r.coins.find((x) => x.t === "XMR") || r.best;
        const hpw = xmr.totalW > 0 ? xmr.h / xmr.totalW : 0;
        return { r, xmr, hpw };
      })
      .sort((a, b) => b.hpw - a.hpw);
    const hashCompare = [...effCompare].sort((a, b) => b.xmr.h - a.xmr.h);
    const maxHpw = Math.max(...effCompare.map((x) => x.hpw), 1);
    const maxHash = Math.max(...hashCompare.map((x) => x.xmr.h), 1);

    const fmtYears = (days) => {
      if (!isFinite(days) || days <= 0) return "亏损不回本";
      const yr = days / 365;
      return yr >= 100 ? `${Math.round(yr)}年` : `${yr.toFixed(1)}年`;
    };

    const rowHtml = (r, isRef = false) => {
      const xmr = r.coins.find((x) => x.t === "XMR") || r.best;
      const hpw = xmr.totalW > 0 ? xmr.h / xmr.totalW : 0;
      const tag = r.dev.data_tag
        ? `<span class="badge ${r.dev.data_tag==='理论推算'?'badge-amber':'badge-purple'}">${r.dev.data_tag}</span>`
        : isRef ? `<span class="badge badge-blue">x86参照</span>` : `<span class="badge badge-mute">Kryptex实测</span>`;
      return `<tr ${isRef ? 'style="background:rgba(59,130,246,0.06);"' : ''}>
        <td><b>${r.dev.name}</b><div style="margin-top:2px;">${tag}</div></td>
        <td class="num">${(xmr.h / 1000).toFixed(2)} KH/s</td>
        <td class="num">${xmr.totalW}W</td>
        <td class="num ${hpw >= 170 ? 'green' : hpw >= 130 ? 'blue' : 'dim'}"><b>${hpw.toFixed(0)}</b></td>
        <td class="num">${fmtPriceBtn(r, { showPlatform: true })}</td>
        <td class="num ${xmr.netDay >= 0 ? 'green' : 'red'}">${fmtCny(xmr.netDay, true)}</td>
        <td class="num ${isFinite(r.paybackDays) && r.paybackDays/365 < 5 ? 'amber' : 'red'}">${fmtYears(r.paybackDays)}</td>
        <td class="num dim">${fmtYears(r.paybackGrossDays)}</td>
      </tr>`;
    };

    const tier = getTier();
    const apTab = state.appleTab || "chart";
    document.getElementById("page-apple").innerHTML = `
      <div class="alert alert-info">
        <div class="alert-title">${APPLE_SVG} Apple M6 在挖矿体系中的真实位置</div>
        <div>
          <b>2026年11月6日上市的 Apple M6（台积电 2nm N2）</b>仅推出了基础版（<b>无 M6 Pro / Max / Ultra</b>），搭载于 24\" iMac（首发指导价 ¥12,499 起）和 14\" MacBook Pro（首发指导价 ¥15,999 起），统一内存带宽 170~200 GB/s。<br/>
          <b>核心结论：能效第一梯队，但绝对算力极低，静态回本普遍 25~100+ 年。</b>Apple 芯片买来<b>绝不可能靠挖矿回本</b>，仅适合本来就开着干活/跑本地 AI 时顺带挂 XMR 补贴一点零花钱。
        </div>
        <div class="alert-tags">
          <span class="badge badge-green">M6 能效 ~200 H/s/W（顶尖梯队）</span>
          <span class="badge badge-amber">算力 ≈ ${r5_3600 ? r5_3600.priceInfo.kind + ' R5 3600 (' + fmtCny(r5_3600.priceInfo.price) + ') 的 ' + (m6VsR5Pct || 75) + '%' : '入门台式 CPU'}</span>
          <span class="badge badge-red">M6 回本 ${m6_12 ? fmtYears(m6_12.paybackDays) : '--'}（含电费）</span>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:10px;">
        <div class="kpi">
          <div class="kpi-label">M6 12核 ${m6_12 ? fmtPriceBtn(m6_12, { compact: true }) : '(MBP)'}</div>
          <div class="kpi-val num blue" style="font-size:17px;">${m6_12 ? fmtCny(m6_12.best.netDay, true) + '/天' : '--'}</div>
          <div class="kpi-sub">推算 6.0 KH/s · 回本 ${m6_12 ? fmtYears(m6_12.paybackDays) : '--'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">M6 10核 ${m6_10 ? fmtPriceBtn(m6_10, { compact: true }) : '(iMac)'}</div>
          <div class="kpi-val num blue" style="font-size:17px;">${m6_10 ? fmtCny(m6_10.best.netDay, true) + '/天' : '--'}</div>
          <div class="kpi-sub">推算 5.15 KH/s · 回本 ${m6_10 ? fmtYears(m6_10.paybackDays) : '--'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">苹果家族最快回本</div>
          <div class="kpi-val num green" style="font-size:17px;">${m4_base ? fmtYears(m4_base.paybackDays) : '--'}</div>
          <div class="kpi-sub">Mac mini M4 ${m4_base ? fmtPriceBtn(m4_base, { compact: true }) : ''}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">M3 Ultra ${m3_ultra ? fmtPriceBtn(m3_ultra, { compact: true }) : ''}</div>
          <div class="kpi-val num ${m3_ultra && m3_ultra.best.netDay >= 0 ? 'amber' : 'red'}" style="font-size:17px;">${m3_ultra ? fmtCny(m3_ultra.best.netDay, true) + '/天' : '--'}</div>
          <div class="kpi-sub">12.7 KH/s · 不敌 ${epyc_7k62 ? fmtCny(epyc_7k62.priceInfo.price) + ' ' : ''}EPYC 7K62</div>
        </div>
      </div>

      <div class="subtabs" role="tablist">
        <button class="subtab-btn ${apTab==='chart'?'active':''}" onclick="window.__setAppleTab('chart')">算力能效图</button>
        <button class="subtab-btn ${apTab==='table'?'active':''}" onclick="window.__setAppleTab('table')">全系对比表</button>
        <button class="subtab-btn ${apTab==='prl'?'active':''}" onclick="window.__setAppleTab('prl')">PRL与结论</button>
      </div>

      ${apTab === "chart" ? `
      <div class="grid-2">
        <div class="card">
          <div class="card-title"><span>绝对算力硬碰硬（XMR RandomX）</span><small>Apple 被 x86 全面碾压</small></div>
          ${hashCompare.map(({ r, xmr }) => {
            const isApple = r.dev.vendor === "Apple";
            const pct = Math.max(4, (xmr.h / maxHash) * 100);
            return `<div class="bar-row">
              <div class="bar-head">
                <span class="bar-name">${isApple ? APPLE_SVG + ' ' : ''}${r.dev.name}</span>
                <span class="num"><b>${(xmr.h/1000).toFixed(2)}</b> KH/s</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%;background:${r.dev.slug.startsWith('apple-m6') ? 'var(--amber)' : isApple ? 'var(--purple)' : 'var(--accent)'};"></div>
              </div>
            </div>`;
          }).join("")}
        </div>
        <div class="card">
          <div class="card-title"><span>每瓦能效硬碰硬（H/s ÷ W）</span><small>M6 与 7945HX 领跑第一梯队</small></div>
          ${effCompare.map(({ r, xmr, hpw }) => {
            const isApple = r.dev.vendor === "Apple";
            const pct = Math.max(4, (hpw / maxHpw) * 100);
            return `<div class="bar-row">
              <div class="bar-head">
                <span class="bar-name">${isApple ? APPLE_SVG + ' ' : ''}${r.dev.name} <span class="mute" style="font-size:10.5px;">(${xmr.totalW}W)</span></span>
                <span class="num"><b>${hpw.toFixed(0)}</b> H/s/W</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%;background:${r.dev.slug.startsWith('apple-m6') ? 'var(--green)' : isApple ? 'var(--purple)' : 'var(--accent)'};"></div>
              </div>
            </div>`;
          }).join("")}
          <div class="mute" style="font-size:11px;margin-top:6px;">
            公平口径：Apple M 系列与移动 HX 按整机 SoC 功耗计，不叠加塔式主板额外 +${state.cpuOverheadW}W / +¥${state.cpuPlatformCost}；桌面/服务器 x86 按当前参数计入。
          </div>
        </div>
      </div>
      ` : ""}

      ${apTab === "table" ? `
      <div class="card">
        <div class="card-title"><span>Apple M1~M6 全系 vs x86 参照（XMR 收益与回本）</span><small>${state.priceMode==='used'?'二手价':'全新价'} · ${state.elecEnabled?tier.name:'不计电费'}</small></div>
        <div class="scen-table-wrap">
          <table class="scen-table" style="min-width:650px;">
            <thead>
              <tr><th>芯片 / 设备</th><th>XMR算力</th><th>功耗</th><th>H/s/W</th><th>参考成本</th><th>日净利</th><th>含电回本</th><th>免费电回本</th></tr>
            </thead>
            <tbody>
              ${refPc.map((r) => rowHtml(r, true)).join("")}
              ${appleAll.map((r) => rowHtml(r, false)).join("")}
            </tbody>
          </table>
        </div>
        <div class="mute" style="font-size:11px;margin-top:8px;line-height:1.55;">
          数据说明：M1~M4 及 M5 基础版为 Kryptex 官方实测；<b>M5 Max</b> 为 XMRig 社区实测区间均值（7.9~8.5 KH/s）；<b>M6 10核/12核</b> 目前尚无大规模 XMRig 实测上报，按 M4(4.13) → M5(4.79, +16%) 与 2nm N2 架构外推为 4.8~5.5 / 5.5~6.5 KH/s（区间中值）。
        </div>
      </div>
      ` : ""}

      ${apTab === "prl" ? `
      <div class="card">
        <div class="card-title"><span>那 Apple M6 能不能用 GPU 挖 PRL (PearlHash)？</span><small>社区有 Metal 矿工，但同样高危</small></div>
        <div style="font-size:12.5px;color:var(--text-dim);line-height:1.7;">
          <p style="margin:0 0 6px;"><b>1. 技术上能跑，但不是主流：</b>开源社区已开发了基于 <b>Metal / MLX</b> 的专用工具（<code>pearl-apple-miner</code>），可调用 Apple Silicon GPU 核心与 CPU SME 跑 <code>int8</code> 矩阵乘法。</p>
          <p style="margin:0 0 6px;"><b>2. 绝对算力仍被独显碾压：</b>根据开源仓库实测，80 核 GPU 的 <b>M3 Ultra 满载约 16 TOPS</b>；而 M6 仅为基础版 10~12 核 GPU，远低于一张 ${cmp50Ev ? fmtCny(cmp50Ev.priceInfo.price) + ' 的 CMP 50HX' : '二手 CMP 50HX'} / RTX 2070 Super（约 80~90 TH/s 矿池算力口径）。</p>
          <p style="margin:0;"><b class="red">3. PRL PIP-3 硬分叉同样把 Apple 排除在外：</b>草案 V4 证书白名单目前<b>仅限 NVIDIA Hopper / Blackwell</b> 架构，Apple Silicon 与 AMD/Intel、RTX 40/30/20 一样面临无法继续挖 PRL 的风险。</p>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>结论：什么时候才值得让 Mac 参与挖矿？</span></div>
        <div style="font-size:12.5px;color:var(--text-dim);line-height:1.7;">
          <ul style="margin:0;padding-left:18px;">
            <li><b>专门买 M6 / Mac mini 挖矿：绝对不推荐。</b>回本周期 35~100 年，远远慢于设备折旧与币价波动。</li>
            <li><b>本来就是 7×24 开机的家庭服务器/办公 Mac：</b>因 M4/M5/M6 功耗仅 22~30W 且几乎静音，若家里未打满三档电价（或有光伏/办公免费电），空闲时跑 XMRrig 挂 <b>XMR</b>（最稳锚点）每月能补贴约 ¥10~¥25 电费——但要注意长期满载对笔记本电池与散热的损耗。</li>
            <li><b>真正发挥 M6 价值的方向：</b>2nm 高能效 + 170~200 GB/s 统一内存 + 双 16 核神经网络引擎，更适合<b>本地跑 7B~32B AI 大模型、音视频处理与全天候低功耗开发服务</b>，其生产力价值远高于挖矿收益两个数量级。</li>
          </ul>
        </div>
      </div>
      ` : ""}
    `;
  }

  // 生成每张 GPU / CPU 卡片的完整数据来源与可信度说明
  function getDataSourcesHtml(dev, isGpu) {
    const isCustom = state.customPrices[dev.slug] != null && state.customPrices[dev.slug] > 0;
    let hashSrc = "";
    if (isGpu) {
      hashSrc = `<a href="https://pool.kryptex.com/device/gpu" target="_blank" rel="noopener" style="color:var(--accent);">Kryptex Pool GPU API</a>（快照 ${DATA.meta.updated_at}）`;
    } else if (dev.data_tag === "XMRig实测" || dev.data_tag === "社区实测") {
      hashSrc = `<a href="https://xmrig.com/benchmark" target="_blank" rel="noopener" style="color:var(--accent);">XMRig 官方基准库</a>（社区提交实测区间中值，功耗按整机估算）`;
    } else if (dev.data_tag === "理论推算") {
      hashSrc = `理论外推（尚无大规模 XMRig 实测，基于 M4→M5(+16%) 与 2nm N2 核心数推算）`;
    } else {
      hashSrc = `<a href="https://pool.kryptex.com/device/cpu" target="_blank" rel="noopener" style="color:var(--accent);">Kryptex Pool CPU API</a>（快照 ${DATA.meta.updated_at}）`;
    }

    let priceSrc = "";
    if (isCustom) {
      priceSrc = `用户自定义统一买入价（¥${state.customPrices[dev.slug]}，覆盖全新/二手模式，全站同步）`;
    } else if (dev.p_src === "cn") {
      priceSrc = `2026-12 国内市场/国行调研价（${dev.p_note}）`;
    } else {
      priceSrc = `换算估算：Kryptex 参考美元价 $${dev.k_usd || 0} × 汇率 ${getUsdCny().toFixed(3)}（${dev.p_note}）`;
    }

    const rateSrc = state.liveTime
      ? `在线实时刷新 (${state.liveTime} · USD/CNY ${getUsdCny().toFixed(3)})`
      : `Kryptex /api/v1/rates 快照（${DATA.meta.updated_at} · USD/CNY ${DATA.meta.usd_cny}）`;

    const extraNote = (dev.slug === "ryzen-9-7945hx" || dev.slug === "ryzen-9-9955hx")
      ? `<div class="amber" style="margin-top:4px;">⚠ 样本说明：7945HX 与 9955HX 均为 16C/32T + 64MB L3（RandomX 受三缓与内存带宽封顶）。7945HX 已上市 3 年且大量用于 MoDT 调优主板（峰值可达 23.4 KH/s）；9955HX 早期提交多为默认 SODIMM 内存与笔记本功耗墙（13~19.5 KH/s），同台紧时序对比两者实际非常接近。</div>`
      : "";

    return `<div class="mini-stat" style="margin-top:10px;background:rgba(15,23,42,0.7);border-color:var(--border-strong);font-size:11px;line-height:1.6;">
      <span class="mute" style="font-weight:700;display:block;margin-bottom:3px;">📌 该设备数据来源与可信度</span>
      <div class="tune-inline"><b>• 算力与功耗：</b>${hashSrc}</div>
      <div class="tune-inline"><b>• 硬件价格：</b>${priceSrc}</div>
      <div class="tune-inline"><b>• 币价与汇率：</b>${rateSrc}</div>
      ${isGpu ? `<div class="tune-inline"><b>• 分叉白名单：</b>Pearl PIP-3 草案 / PR #528 / Issue #465（2026-12-19 核实）</div>` : ""}
      ${extraNote}
    </div>`;
  }

  // 生成每张 GPU / CPU 卡片的完整数据来源与可信度说明 结束
  function getCpuTuningGuide(dev) {
    const n = (dev.name || "").toUpperCase();
    const sock = (dev.socket || "").toUpperCase();
    const isApple = dev.vendor === "Apple";
    const isEpyc = n.includes("EPYC") || sock.includes("SP3") || sock.includes("SP5") || sock.includes("TR");
    const isThreadripper = n.includes("THREADRIPPER");
    const isMobile = !!dev.is_mobile || /HX|HS|BC-250/i.test(n);
    const isAmd = dev.vendor === "AMD";
    const isAm5 = sock.includes("AM5") || /7\d{3}|9\d{3}/.test(n) && isAmd && !isEpyc && !isMobile;

    // 计算理论最佳 RandomX 线程上限（每线程约需 2MB L3 缓存）
    const l3Match = String(dev.l3 || "").match(/(\d+(?:\.\d+)?)\s*MB/i);
    const l3Mb = l3Match ? parseFloat(l3Match[1]) : 0;
    const thrNum = parseInt(dev.threads, 10) || 0;
    const idealThr = l3Mb > 0 && thrNum > 0 ? Math.min(thrNum, Math.max(1, Math.floor(l3Mb / 2))) : (thrNum || null);
    const thrHint = l3Mb > 0
      ? `L3 ${l3Mb}MB ÷ 2MB = ${Math.floor(l3Mb / 2)} 线程上限 → 建议运行 <b>${idealThr} 线程</b>${idealThr < thrNum ? '（受三缓限制，开满反而降效）' : '（三缓充足，可吃满逻辑线程）'}`
      : `按 XMRig 默认自动分配（确保每线程至少 2MB 缓存）`;

    if (isApple) {
      return {
        ramTitle: "板载统一内存（无单/双条插拔）",
        ramDrop: "出厂焊死高带宽 UMA，不存在插单条损失；但请关闭浏览器/LLM 等抢带宽后台。",
        memTune: "M 系列依赖片上统一内存带宽（如 M6 约 170~200 GB/s），无需 XMP/时序调试。",
        ocTune: "不可超频/调压；建议插电并开启高性能模式，笔记本/Mac mini 垫高散热防降频。",
        xmrigTune: "使用原生 arm64 编译版 XMRig；想追求更高 H/s/W 可手动只绑定性能大核（P-core）。",
        thrHint: "Apple 统一内存架构无独立大三缓公式，通常以性能核数为甜点线程数。",
      };
    }
    if (isEpyc || isThreadripper) {
      const ch = sock.includes("SP5") || n.includes("9654") || n.includes("9754") || n.includes("9554") ? "12 通道 DDR5" : "8 通道 DDR4";
      return {
        ramTitle: `服务器多通道（目标：插满 ${ch}）`,
        ramDrop: "实测若只插 1~2 条内存，算力暴跌 <b>50% ~ 70%+</b>（甚至跑不过普通桌面 Ryzen）！务必每通道至少 1 条 RDIMM。",
        memTune: ch.includes("DDR5") ? "插满 12 通道 DDR5-4800+ ECC，BIOS 开启 NUMA/NPS=4 降低跨 CCD 延迟。" : "插满 8 通道 DDR4-3200 ECC（7K62/7742 必做），开启 NPS=4 避免跨节点抢带宽。",
        ocTune: "服务器主板通常锁定电压，无法常规超频；重点在 <b>IPMI/BMC 拉高风扇转速控温</b>，防止满载降频。",
        xmrigTune: "Linux 强烈建议开启 <b>1GB Pages</b>（+1~3%）与每 NUMA 节点 1280 <b>Huge Pages</b>（+20~30%）+ <b>MSR Mod</b>（+5~15%）。",
        thrHint,
      };
    }
    if (isMobile) {
      const isSoldered = /AI MAX|AI 9|AI 7|AI 5|RYZEN 7 250|8945HS|7940HS/i.test(n);
      return {
        ramTitle: isSoldered ? "轻薄/迷你主机（多数板载 LPDDR5X 双/四通道）" : "笔记本/MoDT 双通道（务必插 2 条同规格）",
        ramDrop: isSoldered
          ? "若为可换内存的迷你主机，单条相比双条实测掉 <b>30% ~ 45%</b>；板载 LPDDR5X 尽量选高频高带宽版。"
          : "实测单条内存比双条算力暴跌 <b>30% ~ 50%</b>（单 DDR4/5 通道喂不饱 16C/24C）！强烈建议双条 DDR5-5200/5600。",
        memTune: "尽量上低 CL 双通道内存（如 DDR5-5600 CL40 或更低）；部分迷你主机 BIOS 支持调小参可再涨 3~8%。",
        ocTune: isAmd
          ? "<b>别盲拉定频超频！</b>用 BIOS 或 <b>UXTU</b> 设功耗墙/温度墙（如 7945HX 压在 65~90W）并尝试全核负压 <b>CO -15 ~ -25</b>，能显著提升 H/s/W。"
          : "Intel HX 建议用 ThrottleStop/XTU 降压（-50~-100mV）并限制 PL1/PL2，避免长期 100°C 撞墙掉频。",
        xmrigTune: "Windows 先关 VBS/内存完整性/Secure Boot 再以管理员运行 XMRig，确保 <b>huge pages 100%</b>（+20~30%）和 <b>MSR mod</b> 生效（+5~15%）。",
        thrHint,
      };
    }
    if (isAmd) {
      return {
        ramTitle: isAm5 ? "AM5 双通道 DDR5（必插 2 条，走 2/4 槽）" : "AM4 双通道 DDR4（必插 2 条，走 2/4 槽）",
        ramDrop: "XMRig 实测单条内存仅约 4~6 KH/s 上限；<b>单条相比双条算力暴跌 30% ~ 50%</b>（多核越明显，绝不可省一根内存）。",
        memTune: isAm5
          ? "目标 <b>DDR5-6000 CL30</b>（FCLK 2000~2133 同步 + 收紧 tRFC/次级小参），比默频 4800 算力可高 <b>10% ~ 20%</b>。"
          : "目标 <b>DDR4-3600 CL16/CL14</b>，保持 <b>FCLK=1800（1:1 同步）</b>，压低 tCL/tRFC 收益极明显。",
        ocTune: "<b>核心策略是降压而非盲目超频：</b>开启 PBO + <b>Curve Optimizer 全核 -15 ~ -30</b>，适当限制 PPT（如 7950X 限 170~200W / 开启 ECO 模式），保留 ~98% 算力但省电 20%+、低温 10~15°C。",
        xmrigTune: "关闭 Secure Boot 与 Win 内存完整性/VBS，管理员运行确保 <b>Huge Pages 100%</b>（+20~30%）+ <b>MSR Mod</b>（+5~15%）；Linux 可再开 <b>1GB Pages</b>（+1~3%）。",
        thrHint,
      };
    }
    // Intel 桌面/大小核
    return {
      ramTitle: "Intel 双通道（必插 2 条，走 2/4 槽）",
      ramDrop: "实测单条相比双条算力下降 <b>25% ~ 40%</b>；务必开启 XMP，降低内存延迟比单纯拉高 CPU 频率更有效。",
      memTune: "DDR4 建议 ≥3600 CL16，DDR5 建议 ≥6000 CL30，开启 Gear 1（DDR4）/ 收紧 tCL 与 tRFC。",
      ocTune: "12/13/14 代建议轻微降压（-50~-80mV）+ 限制 PL1/PL2 功率墙（避免高功耗撞墙吃三档电费）；务必刷最新微码 BIOS。",
      xmrigTune: "关 VBS/核心隔离 + 管理员跑 XMRig 启用 <b>Huge Pages</b>（+20~30%）与 <b>MSR Mod</b>（+5~15%）。",
      thrHint,
    };
  }

  // ---------------- 币种波动与风险页面（列表） ----------------
  function renderCoinsPage() {
    const RESEARCH = window.COIN_RESEARCH || {};
    const coins = Object.values(DATA.coins).filter((c) => {
      if (state.coinFilter === "all") return true;
      return c.role.includes(state.coinFilter);
    });
    coins.sort((a, b) => (b.workers || 0) - (a.workers || 0));

    document.getElementById("page-coins").innerHTML = `
      <div class="alert alert-danger" style="cursor:pointer;" onclick="window.__openForkPage()">
        <div class="alert-title">📖 专题：Pearl (PRL) 硬分叉到底是怎么回事？</div>
        <div>什么是硬分叉？旧 INT7 分支还在不在？老显卡是完全不能跑还是效率变低？测试网有老卡在跑吗？<b>点此看强解释与 4 大结局假设推演 →</b></div>
      </div>
      <div class="alert alert-info">
        <div class="alert-title">📊 股票式个股投研视图</div>
        <div>点击下方任意币种卡片，可进入<b>独立深度分析子界面</b>：含长期生命周期走势、代币经济学（每日新币抛压）、五维风险雷达、历史大事记时间轴、多空逻辑与最佳挖矿硬件联动推荐。</div>
      </div>
      <div class="chip-row" style="margin-bottom:12px;">
        <button class="chip ${state.coinFilter==='all'?'active':''}" onclick="window.__setCoinFilter('all')">全部 (${Object.keys(DATA.coins).length})</button>
        <button class="chip ${state.coinFilter==='GPU'?'active':''}" onclick="window.__setCoinFilter('GPU')">GPU 币种</button>
        <button class="chip ${state.coinFilter==='CPU'?'active':''}" onclick="window.__setCoinFilter('CPU')">CPU 币种</button>
      </div>
      <div class="coin-grid">
        ${coins.map((c) => {
          const rs = RESEARCH[c.ticker] || {};
          const rKey = (rs.rating || "C")[0];
          const pColor = (c.chg_30d || 0) >= 0 ? "#10b981" : "#ef4444";
          const hColor = c.net_growth_x > 2 ? "#f59e0b" : c.net_growth_x < 0.5 ? "#8b5cf6" : "#3b82f6";
          return `<div class="coin-card clickable" onclick="window.__openCoin('${c.ticker}')">
            <div class="coin-head">
              <div style="display:flex;gap:9px;align-items:flex-start;min-width:0;">
                <div class="rating-badge rating-${rKey}" title="投研评级">${rs.rating || '?'}</div>
                <div style="min-width:0;">
                  <div class="coin-title">
                    <span>${c.cn_name}</span>
                    <span class="badge badge-mute">${c.role}</span>
                  </div>
                  <div class="mute" style="font-size:11px;margin-top:2px;">${rs.rating_label || c.stability_tag} · ${c.launch_detail}</div>
                </div>
              </div>
              <div class="coin-price">
                <b class="num">${fmtPriceUsd(c.price_usd)}</b>
                <span class="num ${(c.chg_30d||0)>=0?'green':'red'}" style="font-size:11.5px;font-weight:700;">${c.chg_30d!=null ? (c.chg_30d>0?'+':'')+c.chg_30d+'% (30d)' : '无近期K线'}</span>
              </div>
            </div>
            <div class="coin-stats">
              <div class="cs-box"><span>市值</span><b class="num">${fmtMcap(c.market_cap_usd)}</b></div>
              <div class="cs-box"><span>年化波动</span><b class="num">${c.ann_vol!=null ? c.ann_vol+'%' : '--'}</b></div>
              <div class="cs-box"><span>30天回撤</span><b class="num red">${c.mdd_30d!=null ? c.mdd_30d+'%' : '--'}</b></div>
              <div class="cs-box"><span>矿机·抽水</span><b class="num">${c.workers ? (c.workers>=1000?(c.workers/1000).toFixed(0)+'k':c.workers) : '--'}·${c.fee!=null?(c.fee*100).toFixed(0)+'%':'--'}</b></div>
            </div>
            <div class="spark-row">
              <div class="spark-box">
                <div class="spark-label"><span>30天币价(USD)</span><span class="num">${c.p_series.length?c.p_series[0][0]+'~'+c.p_series[c.p_series.length-1][0]:''}</span></div>
                ${buildSparkSVG(c.p_series, pColor, fmtPriceUsd)}
              </div>
              <div class="spark-box">
                <div class="spark-label"><span>${c.net_days?c.net_days+'天算力':'全网算力'}</span><span class="num ${c.net_growth_x>2?'amber':c.net_growth_x<0.5?'purple':'green'}">${c.net_growth_x!=null ? c.net_growth_x+'x' : '--'}</span></div>
                ${buildSparkSVG(c.h_series, hColor, fmtHash)}
              </div>
            </div>
            <div class="coin-note">${rs.thesis || c.history_note}</div>
            ${(() => {
              const mr = evalMyRigsForCoin(c.ticker);
              const parts = mr.rows.map((x) => {
                if (!x.supported) return `<span class="mute">${x.rig.short}: 不支持/无数据</span>`;
                if (x.disabled) return `<span class="red">${x.rig.short}: ${fmtHash(x.h)} (分叉排除)</span>`;
                return `<span><b>${x.rig.short}</b> <span class="blue num">${fmtHash(x.h)}</span> <span class="num ${x.netDay>=0?'green':'red'}">${fmtCny(x.netDay,true)}/天</span></span>`;
              });
              return `<div style="margin-top:7px;padding:6px 8px;background:rgba(139,92,246,0.10);border:1px solid rgba(139,92,246,0.3);border-radius:8px;font-size:11px;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;"><span class="purple" style="font-weight:700;">★ 我的算力:</span>${parts.join("")}</div>`;
            })()}
            <div class="coin-cta">
              <span>${rs.exchanges ? '深度·' + rs.exchanges.slice(0, 18) + (rs.exchanges.length>18?'…':'') : '查看详情'}</span>
              <span>进入股票级投研报告 →</span>
            </div>
          </div>`;
        }).join("")}
      </div>
    `;
  }

  // ---------------- 独立币种股票级深度投研子界面 ----------------
  window.__CHART_REG = {};
  let __chartSeq = 0;

  function chartPointStatus(idx, rawVals, kind) {
    const v = rawVals[idx];
    const maxV = Math.max(...rawVals);
    const minV = Math.min(...rawVals);
    const last = rawVals.length - 1;
    if (v === maxV) return { text: kind === "hash" ? "区间算力峰值" : "区间最高点", cls: "badge-amber" };
    if (v === minV) return { text: kind === "hash" ? "区间算力低谷" : "区间最低点", cls: "badge-purple" };
    if (idx === last) return { text: "最新数据", cls: "badge-blue" };
    const dd = maxV > 0 ? ((v - maxV) / maxV) * 100 : 0;
    const prev = idx > 0 ? rawVals[idx - 1] : v;
    if (kind === "hash") {
      if (v > prev * 1.1) return { text: "算力激增", cls: "badge-amber" };
      if (v < prev * 0.9) return { text: "算力撤离", cls: "badge-purple" };
      return { text: "算力震荡", cls: "badge-mute" };
    }
    if (dd <= -30) return { text: "深度回撤", cls: "badge-red" };
    if (v > prev * 1.04) return { text: "阶段反弹", cls: "badge-green" };
    if (v < prev * 0.96) return { text: "震荡下跌", cls: "badge-red" };
    return { text: "横盘整理", cls: "badge-mute" };
  }

  function updateChartAt(wrapEl, idx) {
    const id = wrapEl.dataset.chartId;
    const meta = window.__CHART_REG[id];
    if (!meta) return;
    const clamped = Math.max(0, Math.min(meta.pts.length - 1, idx));
    const p = meta.pts[clamped];
    const v = p.raw;
    const first = meta.rawVals[0];
    const peak = meta.maxRaw;
    const chg = first > 0 ? ((v - first) / first) * 100 : 0;
    const dd = peak > 0 ? ((v - peak) / peak) * 100 : 0;
    const st = chartPointStatus(clamped, meta.rawVals, meta.kind);

    const line = wrapEl.querySelector(".cross-line");
    const dot = wrapEl.querySelector(".cross-dot");
    const ro = wrapEl.querySelector(".chart-readout");
    if (line) {
      line.setAttribute("x1", p.x.toFixed(1));
      line.setAttribute("x2", p.x.toFixed(1));
      line.style.display = "block";
    }
    if (dot) {
      dot.setAttribute("cx", p.x.toFixed(1));
      dot.setAttribute("cy", p.y.toFixed(1));
      dot.style.display = "block";
    }
    if (ro) {
      const chgCls = chg >= 0 ? "green" : "red";
      ro.innerHTML = `
        <span class="num"><b>${p.date}</b> · <b style="color:${meta.color}">${meta.fmtFn(v)}</b></span>
        <span class="num">较期初 <b class="${chgCls}">${chg>=0?'+':''}${chg.toFixed(1)}%</b> · 较峰值 <b class="${dd<-15?'red':'dim'}">${dd.toFixed(1)}%</b></span>
        <span class="badge ${st.cls}">${st.text}</span>
      `;
    }
  }

  function bindInteractiveCharts(rootEl) {
    (rootEl || document).querySelectorAll(".big-chart[data-chart-id]").forEach((wrap) => {
      const stage = wrap.querySelector(".chart-stage");
      const meta = window.__CHART_REG[wrap.dataset.chartId];
      if (!stage || !meta) return;
      const pick = (clientX) => {
        const rect = stage.getBoundingClientRect();
        const svgX = ((clientX - rect.left) / Math.max(rect.width, 1)) * meta.W;
        const frac = (svgX - meta.padL) / Math.max(meta.plotW, 1);
        const idx = Math.round(Math.max(0, Math.min(1, frac)) * (meta.pts.length - 1));
        updateChartAt(wrap, idx);
      };
      stage.addEventListener("pointerdown", (e) => pick(e.clientX));
      stage.addEventListener("pointermove", (e) => {
        if (e.pointerType === "mouse" || e.buttons > 0) pick(e.clientX);
      });
      stage.addEventListener("touchmove", (e) => {
        if (e.touches && e.touches[0]) pick(e.touches[0].clientX);
      }, { passive: true });
      // 默认把竖线停在最新一天，直观展示交互能力
      updateChartAt(wrap, meta.pts.length - 1);
    });
  }

  function buildBigSVG(series, color, logScale = false, fmtFn = fmtPriceUsd, unitLabel = "USD", kind = "price") {
    if (!series || series.length < 2) {
      return `<div class="dim" style="text-align:center;padding:30px 0;font-size:12px;">暂无足够历史序列</div>`;
    }
    const id = `ch_${++__chartSeq}`;
    const rawVals = series.map((p) => p[1]);
    const vals = logScale ? rawVals.map((v) => Math.log10(Math.max(v, 1e-12))) : rawVals;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const W = 360, H = 166, padL = 62, padR = 10, padT = 22, padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const pts = vals.map((v, i) => {
      const x = padL + (i / (vals.length - 1)) * plotW;
      const y = padT + (1 - (v - min) / span) * plotH;
      return { x, y, raw: rawVals[i], date: series[i][0] };
    });
    const dLine = "M" + pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L");
    const dArea = `${dLine} L${(padL + plotW).toFixed(1)},${(padT + plotH).toFixed(1)} L${padL.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
    const peakPt = pts.reduce((a, b) => (b.raw > a.raw ? b : a), pts[0]);
    const midIdx = Math.floor((pts.length - 1) / 2);

    // 3 条 Y 轴水平刻度（顶/中/底），对数图按反对数反算真实值
    const yTicks = [0, 0.5, 1].map((t) => {
      const y = padT + t * plotH;
      const valLog = max - t * span;
      const realVal = logScale ? Math.pow(10, valLog) : valLog;
      return { y, label: fmtFn(realVal) };
    });

    window.__CHART_REG[id] = { pts, rawVals, maxRaw: Math.max(...rawVals), color, fmtFn, kind, W, padL, plotW };

    return `<div class="big-chart" data-chart-id="${id}">
      <div class="chart-readout"></div>
      <div class="chart-stage">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
          ${yTicks.map((tk) => `
            <line x1="${padL}" y1="${tk.y.toFixed(1)}" x2="${padL + plotW}" y2="${tk.y.toFixed(1)}" stroke="#232d3f" stroke-dasharray="3 3" stroke-width="1" />
            <text x="${padL - 5}" y="${(tk.y + 3.5).toFixed(1)}" text-anchor="end" fill="#8fa0ba" font-size="9.5" font-variant-numeric="tabular-nums">${tk.label}</text>
          `).join("")}
          <text x="${padL - 5}" y="10" text-anchor="end" fill="#7d8ea8" font-size="8.5">${unitLabel}</text>
          <path d="${dArea}" fill="${color}" fill-opacity="0.16" />
          <path d="${dLine}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" />
          <circle cx="${peakPt.x.toFixed(1)}" cy="${peakPt.y.toFixed(1)}" r="3.2" fill="#f59e0b" />
          <line class="cross-line" x1="${pts[pts.length-1].x}" y1="${padT}" x2="${pts[pts.length-1].x}" y2="${padT + plotH}" stroke="#eef2f7" stroke-opacity="0.7" stroke-dasharray="3 2" stroke-width="1.2" />
          <circle class="cross-dot" cx="${pts[pts.length-1].x}" cy="${pts[pts.length-1].y}" r="4.5" fill="${color}" stroke="#0a0d12" stroke-width="1.5" />
          <line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="#32405a" stroke-width="1" />
          <text x="${padL}" y="${H - 6}" text-anchor="start" fill="#8fa0ba" font-size="9.5">${pts[0].date}</text>
          <text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#8fa0ba" font-size="9.5">${pts[midIdx].date}</text>
          <text x="${padL + plotW}" y="${H - 6}" text-anchor="end" fill="#8fa0ba" font-size="9.5">${pts[pts.length - 1].date}</text>
        </svg>
      </div>
      <div class="chart-hint">↔ 点击或左右滑动图面，竖线查看每日数值与状态</div>
    </div>`;
  }

  function renderCoinDetail(ticker) {
    const c = DATA.coins[ticker];
    const rs = (window.COIN_RESEARCH || {})[ticker] || {};
    const rKey = (rs.rating || "C")[0];
    const fx = getUsdCny();
    const dailyEmissionUsd = c.daily_emission && c.price_usd ? c.daily_emission * c.price_usd : null;
    const annInflationPct = dailyEmissionUsd && c.market_cap_usd > 0 ? (dailyEmissionUsd * 365 / c.market_cap_usd) * 100 : null;

    // 推荐硬件（从当前全部 GPU / CPU 中筛选支持此币种并按你当前电价/价格计算的 Top 6）
    const isCpuOnly = c.role === "CPU";
    const poolList = isCpuOnly ? DATA.cpus : (c.role === "GPU/CPU" ? [...DATA.gpus, ...DATA.cpus] : DATA.gpus);
    const bestDevs = poolList
      .filter((d) => d.coins.some((ce) => ce.t === ticker))
      .map((d) => {
        const isGpu = !!(d.arch || d.prl_fork);
        const ev = evaluateDevice(d, isGpu, "current");
        const ce = ev.coins.find((x) => x.t === ticker);
        return { d, isGpu, ev, ce };
      })
      .filter((x) => x.ce)
      .sort((a, b) => b.ce.netDay - a.ce.netDay);

    const radarNames = [
      ["basic", "基本面风险"],
      ["liquidity", "流动性/滑点风险"],
      ["delist", "合规/下架风险"],
      ["tech", "技术与分叉风险"],
      ["dilution", "增发/算力稀释"],
    ];
    const rr = rs.risk_radar || {};
    const pColor = (c.chg_30d || 0) >= 0 ? "#10b981" : "#ef4444";

    const cdTab = state.coinDetailTab || "chart";
    const myRigCardHtml = (() => {
        const mr = evalMyRigsForCoin(ticker);
        const rowsHtml = mr.rows.map((x) => {
          if (!x.supported) {
            return `<div class="mini-stat" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div><b style="margin:0;">${x.rig.label}</b><span class="mute" style="font-size:10.5px;">${x.rig.tip}</span></div>
              <span class="mute" style="font-size:11px;flex-shrink:0;">无实测/不支持</span>
            </div>`;
          }
          const evRig = evaluateDevice(x.dev, true);
          return `<div class="mini-stat" style="margin-bottom:6px;${x.disabled ? 'opacity:0.5;' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <b style="margin:0;display:inline;">${x.rig.label}</b> ${fmtPriceBtn(evRig, { compact: true })}
                <span class="mute" style="font-size:10.5px;display:block;margin-top:2px;">${x.rig.tip}</span>
              </div>
              <div style="text-align:right;flex-shrink:0;">
                <b class="num ${x.disabled ? 'red' : x.netDay>=0 ? 'green' : 'red'}" style="margin:0;font-size:14.5px;">${x.disabled ? '分叉排除' : fmtCny(x.netDay, true) + '/天'}</b>
                <span class="mute num" style="font-size:10px;">${x.disabled ? 'V4拒收' : '月 ' + fmtCny(x.netDay*30, true)}</span>
              </div>
            </div>
            <div class="num" style="display:flex;flex-wrap:wrap;gap:5px 12px;margin-top:5px;padding-top:5px;border-top:1px dashed var(--border);font-size:11.5px;">
              <span>算力 <b class="blue" style="display:inline;font-size:12px;">${fmtHash(x.h)}</b></span>
              <span>功耗 ${x.cardW}W<span class="mute">(含平台${x.totalW}W)</span></span>
              <span>月总收 <b class="blue" style="display:inline;font-size:11.5px;">${fmtCny(x.revCny*30)}</b><span class="mute">(日${fmtCny(x.revCny)})</span></span>
              <span>月电费 ${state.elecEnabled ? fmtCny(x.elecDay*30) : '免'}<span class="mute">(日${state.elecEnabled ? fmtCny(x.elecDay) : '0'})</span></span>
            </div>
          </div>`;
        }).join("");
        const comboHtml = mr.combo
          ? `<div class="mini-stat" style="margin-top:8px;background:rgba(139,92,246,0.12);border-color:rgba(139,92,246,0.4);">
              <span class="purple" style="font-weight:700;">双卡同时开挖真实合并（总用电 ${mr.combo.mineKwh.toFixed(0)} 度/月重算阶梯）</span>
              <b class="num ${mr.combo.netDay>=0?'green':'red'}" style="font-size:13.5px;">月总收入 ${fmtCny(mr.combo.sumRev*30)} − 月电费 ${fmtCny(mr.combo.elecMonth)} = 月净赚 ${fmtCny(mr.combo.netDay*30,true)}</b>
              <span class="mute num" style="font-size:10.5px;">日均：总收 ${fmtCny(mr.combo.sumRev)} − 电费 ${fmtCny(mr.combo.elecDay)} = ${fmtCny(mr.combo.netDay,true)} · 合并 ${mr.combo.sumW}W · 第 ${mr.combo.hitTier} 档（¥${mr.combo.avgRate.toFixed(3)}/度）</span>
            </div>`
          : "";
        return `<div class="card" style="border-color:rgba(139,92,246,0.45);">
          <div class="card-title"><span>★ 我的设备在此币种（3080 Ti 桌面 + 4070 笔记本）</span><small>${scenarioLabel(state.scenario)}</small></div>
          ${rowsHtml}
          ${comboHtml}
          <div class="mute" style="font-size:10.5px;margin-top:6px;">提示：4070 笔记本算力按 Kryptex 实测 115W 满血版计；实际若受散热/功耗墙限制会略低，长期满载建议限充 60%~80% 并架空散热。</div>
        </div>`;
      })();

    const algoCardHtml = (() => {
        const algos = window.ALGO_GUIDES || {};
        // 精准匹配（支持别名归并）
        let ag = algos[c.algo];
        if (!ag && /RandomX|TariRx/i.test(c.algo || "")) ag = algos.RandomX;
        if (!ag && /Autolykos/i.test(c.algo || "")) ag = algos.Autolykos;
        if (!ag && /Xelis/i.test(c.algo || "")) ag = algos.Xelishashv3;
        if (!ag && /Cuckaroo/i.test(c.algo || "")) ag = algos.Cuckaroo29;
        if (!ag && /Ethash/i.test(c.algo || "")) ag = algos.Ethash;
        if (!ag) return `<div class="card dim" style="font-size:12.5px;">暂无该算法的独立伪代码解析。</div>`;
        return `<div class="card">
          <div class="card-title">
            <span>🧠 算法逻辑 · 抗 ASIC 原理 · 调优与收益因子</span>
            <span class="badge badge-${ag.asic_cls}">抗ASIC：${ag.asic_level}</span>
          </div>
          <div style="font-size:12px;color:var(--text-dim);line-height:1.65;">
            <div style="margin-bottom:6px;"><b style="color:var(--text);">算法名称：</b>${ag.name}（关联币种：${ag.coins}）</div>
            <div style="margin-bottom:6px;"><b class="amber">为什么能（或不能）抗 ASIC？</b><br/>${ag.asic_why}</div>
            <div style="margin-bottom:3px;"><b class="blue">核心计算代码逻辑（简化伪代码）：</b></div>
            <pre class="code-block">${ag.pseudo_code}</pre>
            <div style="margin:8px 0 6px;"><b class="green">专属超频 / 降压 / 调优方式：</b><br/>${ag.tuning}</div>
            <div><b style="color:var(--text);">影响该币挖矿收益的主要原因（核心变量）：</b>
              <ul style="margin:4px 0 0;padding-left:18px;">
                ${ag.factors.map((f) => `<li>${f}</li>`).join("")}
              </ul>
            </div>
          </div>
        </div>`;
      })();

    document.getElementById("page-coin-detail").innerHTML = `
      <div class="sub-nav">
        <button class="btn btn-sm" onclick="window.__switchTab('coins')">← 返回币种列表</button>
        ${ticker === "PRL" ? `<button class="btn btn-sm btn-amber" onclick="window.__openForkPage()">📖 硬分叉强解释 →</button>` : `<span class="badge badge-mute">${c.role} · ${c.algo || '--'}</span>`}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div style="display:flex;gap:10px;align-items:flex-start;">
            <div class="rating-badge rating-${rKey}" style="width:42px;height:42px;font-size:20px;">${rs.rating || '?'}</div>
            <div>
              <div style="font-size:18px;font-weight:800;">${c.cn_name}</div>
              <div class="mute" style="font-size:11.5px;">${rs.rating_label || c.stability_tag} · ${c.launch_detail}</div>
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <div class="num" style="font-size:20px;font-weight:800;">${fmtPriceUsd(c.price_usd)}</div>
            <div class="num ${(c.chg_30d||0)>=0?'green':'red'}" style="font-size:12px;font-weight:700;">${c.chg_30d!=null ? (c.chg_30d>0?'+':'')+c.chg_30d+'% (30d)' : '--'}</div>
          </div>
        </div>
        <div style="font-size:13px;font-weight:600;color:var(--text);margin-top:10px;line-height:1.5;">${rs.thesis || c.history_note}</div>
        ${rs.stock_analogy ? `<div class="analogy-box"><b class="blue">📈 股票类比：</b>${rs.stock_analogy}</div>` : ""}
      </div>

      ${ticker === "PRL" ? `<div class="alert alert-danger" style="cursor:pointer;" onclick="window.__openForkPage()">
        <div class="alert-title">⚠️ 置顶必读：PRL PIP-3 硬分叉深度强解释</div>
        <div>包含：什么是硬分叉、旧 INT7 分支还在不在、老显卡是停挖还是降速、测试网有没有老卡在跑、以及 4 大假设结局推演。<b>点此展开专栏 →</b></div>
      </div>` : ""}

      <div class="subtabs" role="tablist">
        <button class="subtab-btn ${cdTab==='chart'?'active':''}" onclick="window.__setCoinDetailTab('chart')">行情走势</button>
        <button class="subtab-btn ${cdTab==='fundamental'?'active':''}" onclick="window.__setCoinDetailTab('fundamental')">基本面</button>
        <button class="subtab-btn ${cdTab==='algo'?'active':''}" onclick="window.__setCoinDetailTab('algo')">算法调优</button>
        <button class="subtab-btn ${cdTab==='hardware'?'active':''}" onclick="window.__setCoinDetailTab('hardware')">硬件(${bestDevs.length})</button>
      </div>

      ${cdTab === "chart" ? `
      ${myRigCardHtml}

      <div class="grid-4" style="margin-bottom:12px;">
        <div class="kpi">
          <div class="kpi-label">流通市值</div>
          <div class="kpi-val num" style="font-size:17px;">${fmtMcap(c.market_cap_usd)}</div>
          <div class="kpi-sub">折合 ${c.market_cap_usd ? fmtCny(c.market_cap_usd * fx) : '--'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">每日新币抛压</div>
          <div class="kpi-val num amber" style="font-size:17px;">${dailyEmissionUsd ? fmtMcap(dailyEmissionUsd) : '--'}</div>
          <div class="kpi-sub">${c.daily_emission ? Math.round(c.daily_emission).toLocaleString() + ' 枚/天' : '类似每日定增解锁'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">估算年化增发率</div>
          <div class="kpi-val num ${annInflationPct > 30 ? 'red' : annInflationPct > 5 ? 'amber' : 'green'}" style="font-size:17px;">${annInflationPct != null ? annInflationPct.toFixed(1) + '%' : '--'}</div>
          <div class="kpi-sub">相对当前流通市值</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">矿池活跃 / 抽水</div>
          <div class="kpi-val num" style="font-size:17px;">${c.workers ? (c.workers>=1000?(c.workers/1000).toFixed(1)+'k':c.workers) : '--'}</div>
          <div class="kpi-sub">${c.fee_type || ''} ${c.fee!=null ? (c.fee*100).toFixed(0)+'%' : ''}</div>
        </div>
      </div>

      ${rs.milestones && rs.milestones.length >= 2 ? `<div class="card">
        <div class="card-title"><span>长期历史周期关键锚点（对数坐标 · 美元）</span><small>看清跨越牛熊的位置</small></div>
        ${buildBigSVG(rs.milestones, "#8b5cf6", true, fmtPriceUsd, "USD(对数)", "price")}
        <div class="detail-grid" style="margin-top:8px;margin-bottom:0;">
          <div class="mini-stat"><span class="mute">历史最高 (ATH)</span><b class="amber">${rs.ath || '--'}</b></div>
          <div class="mini-stat"><span class="mute">历史最低 (ATL)</span><b>${rs.atl || '--'}</b></div>
        </div>
        ${rs.dd_note ? `<div class="mute" style="font-size:11px;margin-top:6px;">${rs.dd_note}（注：长期曲线采用历史关键事件锚点对数缩放，以便同时看清 0.1 到 798 美元级别跨越。）</div>` : ""}
      </div>` : ""}

      <div class="grid-2">
        <div class="card">
          <div class="card-title"><span>近 30 天真实币价走势（USD）</span><small>年化波动 ${c.ann_vol!=null?c.ann_vol+'%':'--'} · 回撤 ${c.mdd_30d!=null?c.mdd_30d+'%':'--'}</small></div>
          ${buildBigSVG(c.p_series, pColor, false, fmtPriceUsd, "USD", "price")}
        </div>
        <div class="card">
          <div class="card-title"><span>${c.net_days ? c.net_days + ' 天全网算力走势' : '全网算力'}</span><small>期初期末比 ${c.net_growth_x!=null?c.net_growth_x+'x':'--'}</small></div>
          ${buildBigSVG(c.h_series, c.net_growth_x > 2 ? "#f59e0b" : c.net_growth_x < 0.5 ? "#8b5cf6" : "#3b82f6", false, fmtHash, "算力", "hash")}
          <div class="mute" style="font-size:10.5px;margin-top:4px;">算力越猛涨（如 PRL 8.59x），单张卡每日分到的币越少；老币算力锐减（0.1x）说明一旦算力回流将遭暴击。</div>
        </div>
      </div>
      ` : ""}

      ${cdTab === "fundamental" ? `
      ${rs.supply ? `<div class="card">
        <div class="card-title"><span>代币经济学（相当于股票 F10 股本与增发）</span></div>
        <div class="detail-grid" style="margin-bottom:0;">
          <div class="mini-stat"><span class="mute">最大供应量</span><b>${rs.supply.max}</b></div>
          <div class="mini-stat"><span class="mute">当前流通量</span><b>${rs.supply.circ}</b></div>
          <div class="mini-stat"><span class="mute">预挖 / VC 占比</span><b>${rs.supply.premine}</b></div>
          <div class="mini-stat"><span class="mute">减半 / 排放机制</span><b>${rs.supply.halving}</b></div>
        </div>
        <div class="mini-stat" style="margin-top:8px;"><span class="mute">主要交易场所与变现流动性</span><b>${rs.exchanges || '--'}</b></div>
      </div>` : ""}

      <div class="grid-2">
        <div class="card">
          <div class="card-title"><span>五维风险雷达（1=低风险，5=极高危）</span></div>
          ${radarNames.map(([k, label]) => {
            const val = rr[k] || 3;
            const col = val >= 4 ? "var(--red)" : val >= 3 ? "var(--amber)" : "var(--green)";
            return `<div class="bar-row">
              <div class="bar-head"><span>${label}</span><span class="num" style="color:${col};font-weight:700;">${val} / 5</span></div>
              <div class="bar-track"><div class="bar-fill" style="width:${val*20}%;background:${col};"></div></div>
            </div>`;
          }).join("")}
          ${rs.risk_explain ? `<div class="mute" style="font-size:11.5px;margin-top:6px;line-height:1.55;">${rs.risk_explain}</div>` : ""}
        </div>

        <div class="card">
          <div class="card-title"><span>重大历史事件时间轴</span></div>
          <div class="timeline">
            ${(rs.timeline || []).map((t) => `<div class="tl-item">
              <div><span class="tl-date">${t.date}</span><span class="tl-event">${t.event}</span></div>
              <div class="tl-impact">${t.impact}</div>
            </div>`).join("") || `<div class="dim" style="font-size:12px;">${c.history_note}</div>`}
          </div>
        </div>
      </div>

      ${(rs.bull || rs.bear) ? `<div class="card">
        <div class="card-title"><span>多空核心逻辑 & 矿工操作结论</span></div>
        <div class="bull-bear-grid">
          <div class="bb-card bb-bull">
            <b class="green">▲ 看多 / 支撑理由</b>
            <ul>${(rs.bull || []).map((x) => `<li>${x}</li>`).join("")}</ul>
          </div>
          <div class="bb-card bb-bear">
            <b class="red">▼ 看空 / 致命风险</b>
            <ul>${(rs.bear || []).map((x) => `<li>${x}</li>`).join("")}</ul>
          </div>
        </div>
        ${rs.verdict ? `<div class="analogy-box" style="margin-top:10px;"><b>🎯 给矿工的人话建议：</b>${rs.verdict}</div>` : ""}
      </div>` : ""}
      ` : ""}

      ${cdTab === "algo" ? algoCardHtml : ""}

      ${cdTab === "hardware" ? `
      <div class="card">
        <div class="card-title"><span>挖 ${c.ticker} 全部支持硬件（${bestDevs.length} 款）</span><small>${state.elecEnabled ? getTier().name : '不计电费'}</small></div>
        <div class="scen-table-wrap">
          <table class="scen-table" style="min-width:620px;">
            <thead><tr><th># / 硬件</th><th>算力</th><th>功耗</th><th>成本</th><th>月总收</th><th>月净利</th><th>日净利</th><th>静态回本</th></tr></thead>
            <tbody>
              ${bestDevs.map(({ d, isGpu, ev, ce }, idx) => {
                const pb = ce.netDay > 0 && ev.totalCapex > 0 ? ev.totalCapex / ce.netDay : Infinity;
                const myTag = isGpu && MY_RIG_SLUGS.has(d.slug) ? ' <span class="badge badge-purple">我的</span>' : '';
                return `<tr>
                  <td><b>#${idx+1} ${d.name.replace("GeForce ", "")}</b>${myTag} ${isGpu && d.prl_fork==='excluded' ? '<span class="badge badge-red">PRL排除</span>' : ''}</td>
                  <td class="num">${fmtHash(ce.h)}</td>
                  <td class="num">${ce.p}W</td>
                  <td class="num">${fmtPriceBtn(ev, { showPlatform: true, compact: true })}</td>
                  <td class="num blue">${fmtCny(ce.revCny*30)}</td>
                  <td class="num ${ce.netDay>=0?'green':'red'}">${fmtCny(ce.netDay*30, true)}</td>
                  <td class="num ${ce.netDay>=0?'green':'red'}"><b>${fmtCny(ce.netDay, true)}</b></td>
                  <td class="num dim">${fmtDays(pb).replace(/ \(.*\)/, '')}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
      ` : ""}
    `;
    if (cdTab === "chart") {
      bindInteractiveCharts(document.getElementById("page-coin-detail"));
    }
  }

  // ---------------- PRL 硬分叉深度强解释专栏 ----------------
  function renderForkPage() {
    const fg = window.PRL_FORK_GUIDE;
    const fkTab = state.forkTab || "qa";
    document.getElementById("page-fork").innerHTML = `
      <div class="sub-nav">
        <button class="btn btn-sm" onclick="window.__switchTab('overview')">← 返回总览</button>
        <button class="btn btn-sm btn-primary" onclick="window.__openCoin('PRL')">看 PRL 股票级研报 →</button>
      </div>

      <div class="alert alert-danger">
        <div class="alert-title">⚡ ${fg.title}（${fg.updated}）</div>
        <div style="line-height:1.65;">${fg.tldr}</div>
      </div>

      <div class="subtabs" role="tablist">
        <button class="subtab-btn ${fkTab==='qa'?'active':''}" onclick="window.__setForkTab('qa')">强解释 QA</button>
        <button class="subtab-btn ${fkTab==='matrix'?'active':''}" onclick="window.__setForkTab('matrix')">硬件与假设</button>
        <button class="subtab-btn ${fkTab==='rtx50'?'active':''}" onclick="window.__setForkTab('rtx50')">5070推演</button>
        <button class="subtab-btn ${fkTab==='cloudcap'?'active':''}" onclick="window.__setForkTab('cloudcap')">租卡天花板</button>
      </div>

      ${fkTab === "qa" ? fg.qas.map((item) => `<div class="qa-card">
        <div class="qa-q">${item.q}</div>
        <div class="qa-a">${item.a}</div>
      </div>`).join("") : ""}

      ${fkTab === "matrix" ? `
      <div class="card">
        <div class="card-title"><span>五大硬件阵营受影响矩阵（PIP-3 严格草案视角）</span></div>
        <div class="scen-table-wrap">
          <table class="scen-table" style="min-width:600px;">
            <thead><tr><th>硬件阵营</th><th>代表型号</th><th>原生 FP8</th><th>草案状态</th><th>真实影响</th></tr></thead>
            <tbody>
              ${fg.matrix.map((m) => `<tr>
                <td><b>${m.group}</b></td>
                <td style="white-space:normal;max-width:170px;text-align:left;">${m.examples}</td>
                <td>${m.fp8}</td>
                <td><span class="badge badge-${m.cls}">${m.status}</span></td>
                <td style="white-space:normal;max-width:220px;text-align:left;color:var(--text-dim);">${m.impact}</td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>四种结局假设推演（像做股票情景分析一样看分叉）</span></div>
        ${fg.hypotheses.map((h) => `<div class="hyp-card hyp-${h.cls}">
          <div class="hyp-head">
            <span>${h.name}</span>
            <span class="badge badge-${h.cls}">${h.prob}</span>
          </div>
          <div style="margin-bottom:5px;"><b>情景设定：</b>${h.desc}</div>
          <div class="dim">
            • <b>对白名单新卡（50系/H100/B200）：</b>${h.wlImpact}<br/>
            • <b>对老显卡（40/30/20/CMP/AMD）：</b>${h.oldImpact}<br/>
            • <b>对币价与盘面：</b>${h.coinImpact}
          </div>
        </div>`).join("")}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
          <button class="btn btn-sm btn-amber" onclick="window.__setScenario('fork_base');window.__switchTab('gpu');">去 GPU 榜模拟：假设A（老卡切次优币）</button>
          <button class="btn btn-sm btn-primary" onclick="window.__setScenario('fork_squeeze80');window.__switchTab('gpu');">模拟：极端踩踏(-80%)</button>
          <button class="btn btn-sm" style="border-color:rgba(16,185,129,0.5);color:var(--green);" onclick="window.__setScenario('fork_wl_50');window.__switchTab('gpu');">模拟：50系红利（算力腰斩×2）</button>
        </div>
      </div>
      ` : ""}

      ${fkTab === "rtx50" ? (() => {
        const wlSlugs = [
          "nvidia-geforce-rtx-5060",
          "nvidia-geforce-rtx-5060-ti",
          "nvidia-geforce-rtx-5070",
          "nvidia-geforce-rtx-5070-ti",
          "nvidia-geforce-rtx-5080",
          "nvidia-geforce-rtx-5090d",
        ];
        let p5070Cur = null, p5070Half = null, p5070Price = "";
        const wlCards = wlSlugs.map((s) => DATA.gpus.find((g) => g.slug === s)).filter(Boolean).map((g) => {
          const s100 = evaluateDevice(g, true, "current");
          const s70 = evaluateDevice(g, true, "fork_wl_70");
          const s50 = evaluateDevice(g, true, "fork_wl_50");
          const s30 = evaluateDevice(g, true, "fork_wl_30");
          const is5070 = g.slug === "nvidia-geforce-rtx-5070";
          if (is5070) {
            p5070Cur = s100.paybackDays;
            p5070Half = s50.paybackDays;
            p5070Price = `${s100.priceInfo.kind} ${fmtCny(s100.priceInfo.price)}`;
          }
          const fmtCell = (r) => `<td class="num ${r.best.netDay>=0?'green':'red'}"><b>${fmtCny(r.best.netDay,true)}</b><div class="mute" style="font-size:9.5px;">${isFinite(r.paybackDays)?(r.paybackDays/30).toFixed(1)+'月':'--'}</div></td>`;
          return `<tr ${is5070 ? 'style="background:rgba(16,185,129,0.09);"' : ''}>
            <td><b>${g.name.replace("GeForce ", "")}</b>${is5070 ? ' <span class="badge badge-green">重点</span>' : ''}<div class="mute" style="font-size:9.5px;margin-top:2px;display:flex;align-items:center;gap:4px;"><span>${fmtHash(s100.best.h)}</span> ${fmtPriceBtn(s100, { showPlatform: true, compact: true })}</div></td>
            ${fmtCell(s100)}
            ${fmtCell(s70)}
            ${fmtCell(s50)}
            ${fmtCell(s30)}
          </tr>`;
        }).join("");
        const pbText = (p5070Cur && isFinite(p5070Cur) && p5070Half && isFinite(p5070Half))
          ? `如 <b>RTX 5070</b>（当前 ${p5070Price}），若全网算力腰斩且币价稳住，回本周期可从 <b>${(p5070Cur/30).toFixed(1)} 个月</b>直接压进 <b>${(p5070Half/30).toFixed(1)} 个月</b>`
          : `点表格里任意显卡价格即可按你的实际入手价重算回本周期`;
        return `<div class="card" style="border-color:rgba(16,185,129,0.4);">
          <div class="card-title"><span>🔥 推演：老卡出局且币价不跌，RTX 50 系（含 5070）会暴赚吗？</span><small>${state.priceMode==='used'?'二手参考':'全新参考'} · ${state.elecEnabled?'含阶梯电费':'不计电费'}</small></div>
          <div style="font-size:12.5px;color:var(--text-dim);line-height:1.65;margin-bottom:9px;">
            <b>数学上完全成立：</b><code>单卡日产币 = (你的算力 ÷ 全网总算力) × 日固定产出(约95万PRL)</code>。由于电费不变，算力下降后多出来的毛收几乎 <b>100% 转化为纯利润</b>（${pbText}）：
          </div>
          <div class="scen-table-wrap">
            <table class="scen-table" style="min-width:500px;">
              <thead><tr><th>显卡（白名单内）</th><th>现状 100%</th><th>剩 70%(×1.43)</th><th>腰斩 50%(×2)</th><th>剩 30%(×3.33)</th></tr></thead>
              <tbody>${wlCards}</tbody>
            </table>
          </div>
          <div style="margin-top:10px;padding:10px 12px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.32);border-radius:9px;font-size:12px;line-height:1.65;color:var(--text-dim);">
            <b class="amber">⚠ 但「短期暴利回本」极难长期维持——四大现实反制力：</b><br/>
            <b>1. 云端数据中心巨鲸瞬间填坑：</b>白名单里不仅有 50 系，还有 H100/H200/B100/B200/B300；Vast.ai / RunPod 等平台躺着海量可按小时租赁的云卡，只要盈利覆盖租金，机构脚本会在数小时~数天内租光空闲云卡把全网算力重新推高。<br/>
            <b>2. FP8 切题后算力比例会重排：</b>表内算力为旧 INT7 基准；切换 FP8 后，原生 FP8 Tensor Core + HBM 的 H100/B200 优势可能比现在更大，消费级 5070 的份额未必等比例放大。<br/>
            <b>3. 币价前提脆弱：</b>PRL 每日固定产出约 95 万枚（约 <b>$150 万刚性抛压</b>），近 30 天已跌 -26.8%；机房与租卡大矿工比散户更冷血，通常 100% 即挖即卖。<br/>
            <b>4. 白名单本身仍有变数（Issue #465）：</b>若最终妥协放开 RTX 40 系，全网算力降幅将大幅收窄，50 系红利会被直接稀释。
          </div>
          <div class="analogy-box" style="margin-top:9px;">
            <b>结论：</b>这更像是<b>「分叉刚落地那几天到几周」的阶段性红利窗口</b>。本来就要买 5070/5070 Ti 打游戏或跑 AI 可以当彩蛋吃；专门借钱/批量扫货赌暴利，风险远大于预期。
            <div style="margin-top:8px;">
              <button class="btn btn-sm btn-primary" onclick="window.__setForkTab('cloudcap')">📊 查看云端租卡套利天花板计算器 →</button>
            </div>
          </div>
        </div>`;
      })() : ""}

      ${fkTab === "cloudcap" ? renderCloudCapTab() : ""}
    `;
  }

  // ---------------- 云端租卡套利天花板计算器 ----------------
  const CLOUD_RENTALS = [
    { id: "vast_5090", label: "RTX 5090", platform: "Vast.ai", gpuName: "GeForce RTX 5090", floorUsdH: 0.27, medianUsdH: 0.62, note: "P2P算力市场地板 $0.27~0.39 / 中位 $0.62" },
    { id: "vast_5080", label: "RTX 5080", platform: "Vast.ai", gpuName: "GeForce RTX 5080", floorUsdH: 0.17, medianUsdH: 0.21, note: "P2P算力市场地板 $0.17 / 中位 $0.21" },
    { id: "vast_5070ti", label: "RTX 5070 Ti", platform: "Vast.ai", gpuName: "GeForce RTX 5070 Ti", floorUsdH: 0.14, medianUsdH: 0.20, note: "P2P算力市场地板 $0.14 / 中位 $0.20" },
    { id: "vast_5070", label: "RTX 5070", platform: "Vast.ai", gpuName: "GeForce RTX 5070", floorUsdH: 0.11, medianUsdH: 0.18, note: "P2P算力市场地板 $0.11 / 中位 $0.15~0.26" },
    { id: "autodl_5090", label: "RTX 5090", platform: "AutoDL国内", gpuName: "GeForce RTX 5090", floorCnyH: 2.78, medianCnyH: 2.78, note: "国内标准公开价 ¥2.78/h（平台限制纯挖矿）" },
    { id: "runpod_5090", label: "RTX 5090", platform: "RunPod社区", gpuName: "GeForce RTX 5090", floorUsdH: 0.69, medianUsdH: 0.69, note: "RunPod Community 社区云 $0.69/h" },
    { id: "pro6000_srv", label: "PRO 6000 Server", platform: "RunPod/Vast", gpuName: "GeForce RTX PRO 6000 Server", floorUsdH: 0.89, medianUsdH: 1.49, note: "RunPod社区 $0.89 / Vast中位 $1.43~1.59" },
    { id: "h100_80g", label: "H100 80G HBM3", platform: "Vast.ai", gpuName: "H100 80Gb HBM3", floorUsdH: 1.47, medianUsdH: 2.53, note: "Vast.ai 地板 $1.47 / 中位 $2.53" },
    { id: "h200", label: "H200", platform: "Vast.ai", gpuName: "H200", floorUsdH: 3.29, medianUsdH: 4.15, note: "Vast.ai 地板 $3.29 / 中位 $4.15" },
    { id: "b200", label: "B200", platform: "Vast.ai", gpuName: "B200", floorUsdH: 3.65, medianUsdH: 7.81, note: "Vast.ai 地板 $3.65 / 中位 $7.81" },
  ];

  function renderCloudCapTab() {
    const fx = getUsdCny();
    const prlMult = state.liveRatesMultiplier["PRL"] || 1;
    const prlPrice = (DATA.coins.PRL?.price_usd || 1.5842) * prlMult;
    const padPct = Number(state.cloudPad) || 0;
    const padMult = 1 + padPct / 100;
    const tierMode = state.cloudTier === "floor" ? "floor" : "median";

    const g5070 = DATA.gpus.find((g) => g.slug === "nvidia-geforce-rtx-5070");
    const ev5070 = g5070 ? evaluateDevice(g5070, true, "current") : null;
    const prl5070 = g5070 ? g5070.coins.find((x) => x.t === "PRL") : null;
    const th5070 = prl5070 ? prl5070.h / 1e12 : 139.71;
    const baseRev5070Usd = prl5070 ? prl5070.rev * prlMult : 1.94;
    const baseU = th5070 > 0 ? baseRev5070Usd / th5070 : 0.01389;
    const elecDay5070 = (state.elecEnabled && ev5070) ? (ev5070.coins.find((x) => x.t === "PRL")?.elecDay || 0) : 0;
    const capex5070 = ev5070 ? ev5070.totalCapex : 7000;
    const totalW5070 = (prl5070?.p || 160) + state.gpuOverheadW;

    const evalRental = (item, useTier, customUsdH) => {
      const g = DATA.gpus.find((x) => x.name === item.gpuName);
      const c = g ? g.coins.find((x) => x.t === "PRL") : null;
      if (!g || !c || !c.h) return null;
      const th = c.h / 1e12;
      const revUsd = c.rev * prlMult;
      const rawUsdH = customUsdH > 0
        ? customUsdH
        : (useTier === "floor"
          ? (item.floorUsdH != null ? item.floorUsdH : item.floorCnyH / fx)
          : (item.medianUsdH != null ? item.medianUsdH : item.medianCnyH / fx));
      const dayUsd = rawUsdH * 24;
      const dayCny = dayUsd * fx;
      const cThRaw = dayUsd / th;
      const cThEff = cThRaw * padMult; // 含安全垫后的边际触发线 $/TH/d
      const eqNetPct = (baseU / cThEff) * 100; // 算力跌剩多少触发租卡回本
      const eqCoinPrice = prlPrice * (cThEff / baseU); // 算力不变(100%)时需币价涨至多少
      const cap5070Usd = cThEff * th5070;
      const cap5070Cny = cap5070Usd * fx;
      const net5070Day = cap5070Cny - elecDay5070;
      const net5070Month = net5070Day * 30;
      const pb5070Months = (net5070Day > 0 && capex5070 > 0) ? (capex5070 / net5070Day) / 30 : Infinity;
      return {
        ...item, th, revUsd, rawUsdH, dayUsd, dayCny, cThRaw, cThEff,
        eqNetPct, eqCoinPrice, cap5070Usd, cap5070Cny, net5070Day, net5070Month, pb5070Months,
      };
    };

    const customUsdHVal = Number(state.cloudCustomUsdH) > 0 ? Number(state.cloudCustomUsdH) : 0;
    const rows = CLOUD_RENTALS.map((it) => evalRental(it, tierMode, 0)).filter(Boolean);
    const minCth = Math.min(...rows.map((r) => r.cThEff));
    const anchorItem = CLOUD_RENTALS.find((it) => it.id === state.cloudAnchorId) || CLOUD_RENTALS[1];
    const anchor = evalRental(anchorItem, tierMode, customUsdHVal);

    // 三道「收益天花板」墙（跟随安全垫与当前 5070 价格/电费实时重算）
    const w1 = evalRental(CLOUD_RENTALS[0], "floor", 0); // Vast 5090 地板 $0.27/h
    const w2 = evalRental(CLOUD_RENTALS[1], "median", 0); // Vast 5080 中位 $0.21/h
    const w2b = evalRental(CLOUD_RENTALS[4], "median", 0); // AutoDL 5090 ¥2.78/h
    const w3 = evalRental(CLOUD_RENTALS[0], "median", 0); // Vast 5090 中位 $0.62/h
    const maxBarCny = Math.max(w3 ? w3.cap5070Cny : 40, anchor ? anchor.cap5070Cny : 30, baseRev5070Usd * fx, 1);

    const fmtPbM = (m) => isFinite(m) ? `${m.toFixed(1)}月` : "--";
    const renderWallBar = (lbl, cnyVal, color, sub) => {
      const pct = Math.max(4, Math.min(100, (cnyVal / maxBarCny) * 100));
      return `<div class="bar-row">
        <div class="bar-head">
          <span class="bar-name"><b>${lbl}</b> <span class="mute" style="font-size:10px;">${sub}</span></span>
          <span class="num"><b>¥${cnyVal.toFixed(2)}</b>/天</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color};"></div></div>
      </div>`;
    };

    const optsHtml = CLOUD_RENTALS.map((it) =>
      `<option value="${it.id}" ${anchorItem.id === it.id ? "selected" : ""}>${it.label} (${it.platform})</option>`
    ).join("");

    return `
      <div class="alert alert-info">
        <div class="alert-title">☁️ 云端租卡边际租金线 = 自有显卡收益天花板（封顶不保底）</div>
        <div style="font-size:12.5px;line-height:1.65;">
          在 PRL 币价固定 <b>$${prlPrice.toFixed(2)}</b> 下（当前每 TH/s 日毛收 <b>$${baseU.toFixed(4)}</b>），一旦全网算力下降让单卡收益<b>略高于最便宜云卡的日租成本</b>，自动化租卡脚本就会立刻抢单填坑，把全网收益重新压回租金线以下。
          最先被触发的<b>不是 H100/B200，而是 Vast.ai 上的消费级 RTX 5090 / 5080 / 5070 Ti</b>！
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:10px;">
        <div class="kpi">
          <div class="kpi-label">锚定租金 (${anchor ? anchor.label : '--'})</div>
          <div class="kpi-val num blue" style="font-size:17px;">${anchor ? `$${anchor.rawUsdH.toFixed(2)}/h` : '--'}</div>
          <div class="kpi-sub">${anchor ? `日租 ¥${anchor.dayCny.toFixed(1)} · ${customUsdHVal > 0 ? '手动输入' : anchor.platform}` : '--'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">触发算力剩余线</div>
          <div class="kpi-val num amber" style="font-size:17px;">${anchor ? `${anchor.eqNetPct.toFixed(1)}%` : '--'}</div>
          <div class="kpi-sub">${anchor ? `或算力100%需币价 $${anchor.eqCoinPrice.toFixed(2)}` : '--'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">5070 日毛收 / 日净上限</div>
          <div class="kpi-val num green" style="font-size:17px;">${anchor ? `¥${anchor.cap5070Cny.toFixed(1)}` : '--'}</div>
          <div class="kpi-sub">${anchor ? `扣电${state.elecEnabled ? '¥' + elecDay5070.toFixed(2) : '免'} → 净 ¥${anchor.net5070Day.toFixed(1)}/天` : '--'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">5070 最快回本 ${ev5070 ? fmtPriceBtn(ev5070, { compact: true }) : ''}</div>
          <div class="kpi-val num ${anchor && anchor.pb5070Months <= 12 ? 'green' : 'amber'}" style="font-size:17px;">${anchor ? fmtPbM(anchor.pb5070Months) : '--'}</div>
          <div class="kpi-sub">${anchor ? `月净上限 ¥${Math.round(anchor.net5070Month)} · 垫+${padPct}%` : '--'}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>🎛 交互推演参数（实时重算全表）</span><small>安全垫 +${padPct}%</small></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px;">
          <div class="seg">
            <button class="${tierMode === 'floor' ? 'active' : ''}" onclick="window.__setCloudTier('floor')">地板抢单价</button>
            <button class="${tierMode === 'median' ? 'active' : ''}" onclick="window.__setCloudTier('median')">批量中位价</button>
          </div>
          <div class="seg">
            <button class="${padPct === 0 ? 'active' : ''}" onclick="window.__setCloudPad(0)">0% 裸保本</button>
            <button class="${padPct === 10 ? 'active' : ''}" onclick="window.__setCloudPad(10)">+10% 量化脚本</button>
            <button class="${padPct === 20 ? 'active' : ''}" onclick="window.__setCloudPad(20)">+20% 人工裸挖</button>
          </div>
        </div>
        <div class="search-row" style="align-items:center;">
          <select class="input" id="cloudAnchorSel" onchange="window.__setCloudAnchor(this.value)" style="flex:1.2;">${optsHtml}</select>
          <input class="input num" type="number" min="0" step="0.01" id="cloudCustomInp" value="${state.cloudCustomUsdH || ''}" placeholder="自定义 $/h" style="flex:0.8;" onkeydown="if(event.key==='Enter')window.__applyCloudCustom()" />
          <button class="btn btn-sm btn-primary" onclick="window.__applyCloudCustom()">应用</button>
          ${customUsdHVal > 0 ? `<button class="btn btn-sm" onclick="window.__clearCloudCustom()">重置</button>` : ''}
        </div>
        <div class="mute" style="font-size:10.5px;margin-top:6px;">
          💡 安全垫说明：<b>+5%~10%</b> 覆盖矿池抽水(~1%) + 镜像部署/掉线空跑(~3%) + 卖币对冲滑点(~2-3%)，量化抢单脚本在此区间开机；无对冲人工裸挖通常要求 <b>+15%~30%</b>。
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>🧱 三道「收益天花板」墙对比（自有 RTX 5070 视角）</span><small>${state.elecEnabled ? `${getTier().name} · ${totalW5070}W` : '不计电费'}</small></div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          ${w1 ? `<div class="hyp-card hyp-blue" style="margin-bottom:0;">
            <div class="hyp-head"><span>第一道墙 · 地板捡漏卡（秒被抢光）</span><span class="badge badge-blue">算力剩 ${w1.eqNetPct.toFixed(1)}%</span></div>
            <div class="dim">锚定 Vast.ai 地板 5090 ($0.27/h) / 5080 ($0.17/h) / 5070 Ti ($0.14/h) +${padPct}% 垫；币价不变时只需算力跌 <b>${Math.max(0, 100 - w1.eqNetPct).toFixed(0)}%</b> 即触发。<br/>
            5070 毛收上限 <b>¥${w1.cap5070Cny.toFixed(2)}/天</b> → 净赚 <b class="green">¥${w1.net5070Day.toFixed(2)}/天（月 ¥${Math.round(w1.net5070Month)}）</b> · 当前价回本 <b>${fmtPbM(w1.pb5070Months)}</b>。</div>
          </div>` : ''}
          ${w2 && w2b ? `<div class="hyp-card hyp-green" style="margin-bottom:0;border-left-color:var(--green);">
            <div class="hyp-head"><span>第二道墙 · 中位硬墙（最现实）</span><span class="badge badge-green">算力剩 ${w2b.eqNetPct.toFixed(0)}% ~ ${w2.eqNetPct.toFixed(0)}%</span></div>
            <div class="dim">地板卡库存有限，真正能涌入数万张填坑的是 <b>Vast.ai 中位 5080 ($0.21/h) / 5070 Ti ($0.20/h)</b> 与 <b>AutoDL 5090 (¥2.78/h)</b>（+${padPct}% 垫）。<br/>
            5070 毛收上限 <b>¥${w2.cap5070Cny.toFixed(2)} ~ ¥${w2b.cap5070Cny.toFixed(2)}/天</b> → 净赚 <b class="green">¥${w2.net5070Day.toFixed(2)} ~ ¥${w2b.net5070Day.toFixed(2)}/天（月 ¥${Math.round(w2.net5070Month)} ~ ¥${Math.round(w2b.net5070Month)}）</b> · 回本 <b>${fmtPbM(w2b.pb5070Months)} ~ ${fmtPbM(w2.pb5070Months)}</b>。</div>
          </div>` : ''}
          ${w3 ? `<div class="hyp-card hyp-amber" style="margin-bottom:0;">
            <div class="hyp-head"><span>第三道墙 · 极限脉冲（难撑几天）</span><span class="badge badge-amber">算力剩 ${w3.eqNetPct.toFixed(1)}%</span></div>
            <div class="dim">只有老卡几乎全部出局且中位 5080/5070 Ti 租空时，才会短时撞上 Vast 5090 中位价 ($0.62/h) +${padPct}% 垫。<br/>
            5070 脉冲毛收可达 <b>¥${w3.cap5070Cny.toFixed(2)}/天</b> → 净赚 <b class="amber">¥${w3.net5070Day.toFixed(2)}/天（月 ¥${Math.round(w3.net5070Month)}）</b> · 回本 <b>${fmtPbM(w3.pb5070Months)}</b>，但机构算力 100% 即挖即卖易反过来砸盘。</div>
          </div>` : ''}
        </div>
        ${renderWallBar("当前 5070 日毛收", baseRev5070Usd * fx, "#3b82f6", "分叉前现状")}
        ${w1 ? renderWallBar("① 地板捡漏墙", w1.cap5070Cny, "#60a5fa", "Vast 5090 $0.27/h") : ""}
        ${w2 ? renderWallBar("② 中位墙(5080)", w2.cap5070Cny, "#10b981", "Vast 5080 $0.21/h") : ""}
        ${w2b ? renderWallBar("② 中位墙(AutoDL)", w2b.cap5070Cny, "#059669", "AutoDL 5090 ¥2.78/h") : ""}
        ${w3 ? renderWallBar("③ 极限脉冲墙", w3.cap5070Cny, "#f59e0b", "Vast 5090 $0.62/h") : ""}
        ${state.elecEnabled ? renderWallBar("电费成本底线", elecDay5070, "#ef4444", `${totalW5070}W 阶梯电费`) : ""}
      </div>

      <div class="card">
        <div class="card-title"><span>10 组白名单云卡回本线全景表</span><small>点行切锚定 · 可横滑</small></div>
        <div class="scen-table-wrap">
          <table class="scen-table" style="min-width:660px;">
            <thead>
              <tr><th>显卡 / 平台</th><th>跌剩多少回本</th><th>$/TH/d(含垫)</th><th>租金($/h·¥/天)</th><th>算力</th><th>当前日收</th><th>100%保本币价</th><th>5070月净上限</th></tr>
            </thead>
            <tbody>
              ${rows.map((r) => {
                const isMin = Math.abs(r.cThEff - minCth) < 1e-6;
                const isAct = r.id === anchorItem.id;
                return `<tr style="cursor:pointer;${isAct ? 'background:rgba(59,130,246,0.12);' : isMin ? 'background:rgba(16,185,129,0.08);' : ''}" onclick="window.__setCloudAnchor('${r.id}')">
                  <td><b>${r.label}</b>${isMin ? ' <span class="badge badge-green">最先触发</span>' : ''}<div class="mute" style="font-size:9.5px;">${r.platform}</div></td>
                  <td class="num ${r.eqNetPct >= 70 ? 'green' : r.eqNetPct >= 45 ? 'amber' : 'red'}"><b>${r.eqNetPct.toFixed(1)}%</b><div class="mute" style="font-size:9.5px;">月净¥${Math.round(r.net5070Month)}</div></td>
                  <td class="num ${isMin ? 'green' : ''}"><b>$${r.cThEff.toFixed(4)}</b></td>
                  <td class="num">$${r.rawUsdH.toFixed(2)}<div class="mute" style="font-size:9.5px;">¥${r.dayCny.toFixed(1)}/天</div></td>
                  <td class="num">${r.th.toFixed(1)} TH</td>
                  <td class="num">$${r.revUsd.toFixed(2)}</td>
                  <td class="num">$${r.eqCoinPrice.toFixed(2)}</td>
                  <td class="num blue"><b>¥${Math.round(r.net5070Month)}</b><div class="mute" style="font-size:9.5px;">${fmtPbM(r.pb5070Months)}</div></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
        <div class="mute" style="font-size:10.5px;margin-top:7px;line-height:1.55;">
          ← 左右滑动表格可查看算力、当前日收、100% 算力保本币价与回本月数。报价来源：2026-12 Vast.ai（地板/中位）、RunPod Community、AutoDL 官方公开价；算力来自 Kryptex 2026-12-19 快照（旧 INT7 基准）。
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>⚠ 两个必知的现实变量（别把天花板当保底）</span></div>
        <div style="font-size:12.5px;color:var(--text-dim);line-height:1.7;">
          <p style="margin:0 0 6px;"><b class="red">1. 它只「封顶」不「保底」：</b>如果分叉后 PRL 币价跌破 $${prlPrice.toFixed(2)}（近 30 天已跌 -26.8%），云端租卡会全线退出，但你的自有卡真实收入也会同步下滑，最终演变成自有卡之间硬抗电费互卷。</p>
          <p style="margin:0;"><b class="amber">2. FP8 切题与云平台风控：</b>切换 FP8 后 H100/B200 相对 50 系的算力比可能拉大，若放大 3~4 倍企业卡也会提前进场压低天花板；另 <b>AutoDL / RunPod</b> 通常禁止长期跑纯 PoW 挖矿（有封号风险），真正最快把坑填平的是 <b>Vast.ai / Clore.ai</b> 等允许自由调度算力的 P2P 市场（许多机器本身就挂在「AI 租用 ↔ 挖矿」之间自动切换）。</p>
        </div>
      </div>
    `;
  }

  // ---------------- 参数弹窗 ----------------
  function openSettings() {
    document.getElementById("settingsModal").classList.add("open");
    syncSettingsForm();
  }
  function closeSettings() {
    document.getElementById("settingsModal").classList.remove("open");
  }
  function syncSettingsForm() {
    const t = getTier();
    document.getElementById("setPreset").value = state.presetId;
    document.getElementById("setBaseKwh").value = state.baseKwh;
    document.getElementById("setT1").value = t.t1;
    document.getElementById("setT2").value = t.t2;
    document.getElementById("setT3").value = t.t3;
    document.getElementById("setLim1").value = t.lim1;
    document.getElementById("setLim2").value = t.lim2;
    document.getElementById("setGpuOverhead").value = state.gpuOverheadW;
    document.getElementById("setCpuOverhead").value = state.cpuOverheadW;
    document.getElementById("setGpuPlat").value = state.gpuPlatformCost;
    document.getElementById("setCpuPlat").value = state.cpuPlatformCost;
    document.getElementById("setResidual").value = state.residualPct;
    document.getElementById("setMinGpuMonth").value = state.minGpuMonth;
    document.getElementById("setExcludeFork").value = state.excludeForkInvalid ? "1" : "0";
    const isCustom = state.presetId === "custom";
    ["setT1", "setT2", "setT3", "setLim1", "setLim2"].forEach((id) => {
      document.getElementById(id).disabled = !isCustom;
    });
    updateTierPreview();
  }

  function updateTierPreview() {
    const t = getTier();
    const base = Number(document.getElementById("setBaseKwh").value) || 0;
    const sample = calcMonthlyElec(300, t, base);
    document.getElementById("tierPreview").innerHTML = `
      <b>当前档位：</b>0~${t.lim1}度 ¥${t.t1} ｜ ${t.lim1}~${t.lim2}度 ¥${t.t2} ｜ >${t.lim2}度 ¥${t.t3}<br/>
      <b>试算举例（1台 300W 设备连跑 30 天）：</b><br/>
      月新增用电 <b>${sample.mineKwh.toFixed(0)} 度</b>（总用电 ${sample.endKwh.toFixed(0)} 度，最高触达 <b>第 ${sample.hitTier} 档</b>）<br/>
      真实边际电费 <b>¥${sample.marginal.toFixed(1)}/月</b>（折合 <b>¥${sample.avgRate.toFixed(3)}/度</b>，¥${sample.dailyCost.toFixed(2)}/天）
    `;
  }

  async function refreshLiveRates() {
    const btn = document.getElementById("btnRefreshLive");
    const statusEl = document.getElementById("liveStatus");
    if (btn) btn.textContent = "刷新中...";
    try {
      const resp = await fetch("https://pool.kryptex.com/api/v1/rates");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const live = await resp.json();
      if (live && live.fiat && live.fiat.CNY) {
        state.liveUsdCny = live.fiat.CNY;
      }
      if (live && live.crypto) {
        const mult = {};
        Object.entries(DATA.coins).forEach(([ticker, c]) => {
          const k = ticker.split("_")[0];
          if (live.crypto[k] && c.price_usd > 0) {
            mult[k] = live.crypto[k] / c.price_usd;
          }
        });
        state.liveRatesMultiplier = mult;
      }
      state.liveTime = new Date().toLocaleTimeString();
      if (statusEl) statusEl.textContent = `已实时同步 (${state.liveTime} · USD/CNY ${getUsdCny().toFixed(2)})`;
      if (btn) btn.textContent = "✓ 已同步";
      renderActiveTab();
    } catch (e) {
      if (statusEl) statusEl.textContent = `实时刷新受网络/跨域限制，继续使用 ${DATA.meta.updated_at} 快照`;
      if (btn) btn.textContent = "刷新失败(用快照)";
    }
  }

  // ---------------- 单设备统一改价弹窗 ----------------
  let currentEditSlug = null;
  function openPriceEditor(slug) {
    const found = findDeviceBySlug(slug);
    if (!found) return;
    currentEditSlug = slug;
    const { dev, isGpu } = found;
    const ev = evaluateDevice(dev, isGpu);
    const isCustom = ev.priceInfo.isCustom;
    const curVal = isCustom ? Number(state.customPrices[slug]) : (ev.priceInfo.price || "");
    const titleEl = document.getElementById("priceEditTitle");
    if (titleEl) titleEl.textContent = `✎ 改价：${dev.name}`;
    const platHint = ev.platformCost > 0
      ? `<div class="field-hint" style="margin-top:6px;">注意：该 CPU/设备当前还会叠加平台成本 <b class="amber">¥${ev.platformCost}</b>（含平台总成本 = 单价 + ¥${ev.platformCost}；可在「电费/参数」里调为 0）。</div>`
      : `<div class="field-hint" style="margin-top:6px;">当前平台附加成本为 ¥0，你输入的单价将直接用于<b>全站每一处</b>的成本、百元收益、年化 ROI、回本周期与推演表。</div>`;
    document.getElementById("priceEditBody").innerHTML = `
      <div class="pe-summary">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <b style="font-size:13.5px;">${dev.name}</b>
          <span class="badge ${isGpu ? (dev.prl_fork === 'whitelist' ? 'badge-green' : 'badge-red') : 'badge-blue'}">${isGpu ? (dev.prl_fork === 'whitelist' ? 'PRL白名单' : 'PRL排除') : 'CPU'}</span>
        </div>
        <div class="mute num" style="font-size:11.5px;margin-top:5px;">
          默认参考：全新 <b style="color:var(--text);">${dev.p_new ? fmtExactCny(dev.p_new) : '无/停产'}</b> ｜ 二手 <b style="color:var(--text);">${dev.p_used ? fmtExactCny(dev.p_used) : '无'}</b>
        </div>
        <div class="mute" style="font-size:10.5px;margin-top:3px;">来源：${dev.p_note || '--'}</div>
      </div>
      <div class="field">
        <label><span>统一买入价 (¥ 人民币)</span><span class="purple">${isCustom ? '★ 当前为自定义价' : '当前用默认' + ev.priceInfo.kind + '价'}</span></label>
        <input class="input num" type="number" min="1" step="50" id="peInputVal" value="${curVal}" placeholder="输入你实际的入手价" onkeydown="if(event.key==='Enter')window.__savePriceModal()" />
        <div class="pe-quick-btns">
          ${dev.p_new ? `<button type="button" class="btn btn-sm" onclick="document.getElementById('peInputVal').value=${dev.p_new}">填入全新 ${fmtExactCny(dev.p_new)}</button>` : ''}
          ${dev.p_used ? `<button type="button" class="btn btn-sm" onclick="document.getElementById('peInputVal').value=${dev.p_used}">填入二手 ${fmtExactCny(dev.p_used)}</button>` : ''}
          ${isCustom ? `<button type="button" class="btn btn-sm" onclick="window.__resetPriceModal()">恢复默认参考</button>` : ''}
        </div>
        ${platHint}
      </div>
      <div class="field-hint" style="margin-bottom:10px;">
        ✅ 保存后无论顶部切「二手价」还是「全新价」，该设备在 <b>总览 / 压力测试 / 百元收益榜 / 实调研排行 / GPU·CPU 列表 / M系列 / 币种硬件表 / 5070 推演表</b> 里全部使用你填的同一个价格计算和显示。
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-primary" style="flex:1;justify-content:center;padding:10px;" onclick="window.__savePriceModal()">保存并全站同步</button>
        <button type="button" class="btn" style="justify-content:center;padding:10px;" onclick="window.__openPriceManagerFromSingle()">管理全部价格</button>
      </div>
    `;
    document.getElementById("priceEditModal").classList.add("open");
    setTimeout(() => {
      const inp = document.getElementById("peInputVal");
      if (inp) { inp.focus(); inp.select(); }
    }, 60);
  }
  function closePriceEditor() {
    document.getElementById("priceEditModal").classList.remove("open");
  }

  // ---------------- 全部 305 款设备价格管理面板 ----------------
  let pmFilter = "all"; // all | custom | gpu | cpu | rtx50 | mine | apple
  let pmSearch = "";
  let pmShowIO = false;
  let pmConfirmResetAll = false;

  function openPriceManager(initialFilter) {
    if (initialFilter) pmFilter = initialFilter;
    pmConfirmResetAll = false;
    document.getElementById("priceManagerModal").classList.add("open");
    renderPriceManager();
  }
  function closePriceManager() {
    document.getElementById("priceManagerModal").classList.remove("open");
    pmShowIO = false;
    pmConfirmResetAll = false;
  }

  function renderPriceManager() {
    const customCnt = countCustomPrices();
    const allDevs = [
      ...DATA.gpus.map((dev) => ({ dev, isGpu: true })),
      ...DATA.cpus.map((dev) => ({ dev, isGpu: false })),
    ];
    const q = pmSearch.trim().toLowerCase();
    const list = allDevs.filter(({ dev, isGpu }) => {
      if (pmFilter === "custom" && !(state.customPrices[dev.slug] > 0)) return false;
      if (pmFilter === "gpu" && !isGpu) return false;
      if (pmFilter === "cpu" && isGpu) return false;
      if (pmFilter === "mine" && !(isGpu && MY_RIG_SLUGS.has(dev.slug))) return false;
      if (pmFilter === "apple" && !(dev.vendor === "Apple")) return false;
      if (pmFilter === "rtx50") {
        const n = (dev.name || "").toUpperCase();
        if (!(isGpu && (n.includes("5090") || n.includes("5080") || n.includes("5070") || n.includes("5060") || n.includes("5050")))) return false;
      }
      if (q) {
        return dev.name.toLowerCase().includes(q) || dev.slug.toLowerCase().includes(q) || (dev.vendor || "").toLowerCase().includes(q);
      }
      return true;
    });

    const filters = [
      ["all", `全部(${allDevs.length})`],
      ["custom", `已改(${customCnt})`],
      ["rtx50", "RTX 50"],
      ["mine", "我的设备"],
      ["gpu", `GPU(${DATA.gpus.length})`],
      ["cpu", `CPU(${DATA.cpus.length})`],
      ["apple", "Apple M"],
    ];

    const rowsHtml = list.length ? list.map(({ dev, isGpu }) => {
      const ev = evaluateDevice(dev, isGpu);
      const isCustom = ev.priceInfo.isCustom;
      const val = isCustom ? Number(state.customPrices[dev.slug]) : (ev.priceInfo.price || "");
      return `<div class="pm-row ${isCustom ? 'is-custom' : ''}" data-pmrow="${dev.slug}">
        <div class="pm-info">
          <div class="pm-name">${isCustom ? '<span class="purple">★</span> ' : ''}${dev.name.replace("GeForce ", "")}</div>
          <div class="pm-ref num">${isGpu ? 'GPU' : 'CPU'} · 新 ${dev.p_new ? fmtExactCny(dev.p_new) : '--'} / 二手 ${dev.p_used ? fmtExactCny(dev.p_used) : '--'}${ev.platformCost > 0 ? ` · +平台${fmtExactCny(ev.platformCost)}` : ''}</div>
        </div>
        <div class="pm-ctrl">
          <input class="pm-input num" type="number" min="1" step="50" value="${val}" data-pminput="${dev.slug}" onkeydown="if(event.key==='Enter')window.__pmApply('${dev.slug}')" />
          <button type="button" class="btn btn-sm btn-primary" onclick="window.__pmApply('${dev.slug}')">存</button>
          ${isCustom ? `<button type="button" class="btn btn-sm" title="恢复默认" onclick="window.__pmReset('${dev.slug}')">↺</button>` : ''}
        </div>
      </div>`;
    }).join("") : `<div class="dim" style="text-align:center;padding:24px;font-size:12px;">没有匹配的设备，换个关键词或筛选试试。</div>`;

    const ioHtml = pmShowIO ? `
      <div style="margin-top:8px;padding:8px;background:var(--bg-elev);border:1px solid var(--border);border-radius:9px;">
        <div style="font-size:11px;color:var(--text-dim);">复制下方 JSON 保存备份，或在另一台手机粘贴后点「导入覆盖」：</div>
        <textarea class="pm-io-area" id="pmIoText">${JSON.stringify(state.customPrices, null, 2)}</textarea>
        <div style="display:flex;gap:6px;margin-top:6px;">
          <button type="button" class="btn btn-sm btn-primary" onclick="window.__pmImportJson()">导入并覆盖</button>
          <button type="button" class="btn btn-sm" onclick="window.__pmCopyJson()">复制 JSON</button>
          <button type="button" class="btn btn-sm" onclick="window.__pmToggleIO()">收起</button>
        </div>
      </div>` : "";

    const body = document.getElementById("priceMgrBody");
    const hadFocus = document.activeElement && document.activeElement.id === "pmSearchInput";
    const selPos = hadFocus ? document.activeElement.selectionStart : null;
    body.innerHTML = `
      <div class="pm-toolbar">
        <div class="search-row" style="margin-bottom:6px;">
          <input class="input" id="pmSearchInput" placeholder="搜索全部 305 款：5070 / 5070 Ti / 3080 Ti / M6 / 7945HX..." value="${pmSearch.replace(/"/g, '&quot;')}" />
          <button type="button" class="btn btn-sm" style="white-space:nowrap;flex-shrink:0;" onclick="window.__pmToggleIO()">导入/导出</button>
        </div>
        <div class="chip-row">
          ${filters.map(([k, lbl]) => `<button type="button" class="chip ${pmFilter === k ? 'active' : ''}" onclick="window.__pmSetFilter('${k}')">${lbl}</button>`).join("")}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:6px;font-size:11px;">
          <span class="mute">匹配 <b>${list.length}</b> 款 · 已自定 <b class="purple">${customCnt}</b> 款（改一次全站统一联动）</span>
          ${customCnt > 0 ? `<button type="button" class="btn btn-sm ${pmConfirmResetAll ? 'btn-amber' : ''}" onclick="window.__pmResetAll()">${pmConfirmResetAll ? '再点确认清空' : '清空自定价'}</button>` : ''}
        </div>
        ${ioHtml}
      </div>
      <div class="pm-list">${rowsHtml}</div>
    `;
    const sEl = document.getElementById("pmSearchInput");
    sEl.addEventListener("input", (e) => {
      pmSearch = e.target.value;
      renderPriceManager();
    });
    if (hadFocus && sEl) {
      sEl.focus();
      if (selPos != null) sEl.setSelectionRange(selPos, selPos);
    }
  }

  // 暴露少量全局回调供内联按钮调用
  window.__switchTab = switchTab;
  window.__setOverviewTab = (t) => { state.overviewTab = t; saveState(); renderOverview(); };
  window.__setCnRankType = (t) => { state.cnRankType = t; saveState(); renderOverview(); };
  window.__setCoinDetailTab = (t) => { state.coinDetailTab = t; saveState(); if (state.activeCoin) renderCoinDetail(state.activeCoin); };
  window.__setAppleTab = (t) => { state.appleTab = t; saveState(); renderApplePage(); };
  window.__setForkTab = (t) => { state.forkTab = t; saveState(); renderForkPage(); };
  window.__setCloudTier = (t) => { state.cloudTier = t; state.cloudCustomUsdH = ""; saveState(); renderForkPage(); };
  window.__setCloudPad = (p) => { state.cloudPad = Number(p) || 0; saveState(); renderForkPage(); };
  window.__setCloudAnchor = (id) => { state.cloudAnchorId = id; state.cloudCustomUsdH = ""; saveState(); renderForkPage(); };
  window.__applyCloudCustom = () => {
    const inp = document.getElementById("cloudCustomInp");
    const v = Number(inp ? inp.value : 0);
    state.cloudCustomUsdH = v > 0 ? String(v) : "";
    saveState();
    renderForkPage();
  };
  window.__clearCloudCustom = () => { state.cloudCustomUsdH = ""; saveState(); renderForkPage(); };
  window.__openCoin = (ticker) => openCoinDetail(ticker);
  window.__openForkPage = () => openForkPage();
  window.__setScenario = (sc) => { state.scenario = sc; saveState(); renderActiveTab(); };
  window.__setCoinFilter = (f) => { state.coinFilter = f; saveState(); renderCoinsPage(); };
  window.__openPriceEditor = openPriceEditor;
  window.__openPriceManager = openPriceManager;
  window.__openPriceManagerFromSingle = () => { closePriceEditor(); openPriceManager(); };
  window.__savePriceModal = () => {
    if (!currentEditSlug) return;
    const inp = document.getElementById("peInputVal");
    const v = Number(inp ? inp.value : 0);
    if (!(v > 0)) { showToast("请输入大于 0 的有效金额"); return; }
    state.customPrices[currentEditSlug] = Math.round(v * 100) / 100;
    const found = findDeviceBySlug(currentEditSlug);
    saveState();
    closePriceEditor();
    renderActiveTab();
    showToast(`已全站同步：${found ? found.dev.name.replace("GeForce ", "") : currentEditSlug} = ${fmtCny(state.customPrices[currentEditSlug])}`);
  };
  window.__resetPriceModal = () => {
    if (!currentEditSlug) return;
    delete state.customPrices[currentEditSlug];
    saveState();
    closePriceEditor();
    renderActiveTab();
    showToast("已恢复默认参考价并全站同步");
  };
  window.__pmSetFilter = (f) => { pmFilter = f; pmConfirmResetAll = false; renderPriceManager(); };
  window.__pmToggleIO = () => { pmShowIO = !pmShowIO; renderPriceManager(); };
  window.__pmApply = (slug) => {
    const inp = document.querySelector(`[data-pminput="${slug}"]`);
    const v = Number(inp ? inp.value : 0);
    if (!(v > 0)) { showToast("请输入大于 0 的金额"); return; }
    state.customPrices[slug] = Math.round(v * 100) / 100;
    const found = findDeviceBySlug(slug);
    saveState();
    renderActiveTab();
    renderPriceManager();
    showToast(`已同步 ${found ? found.dev.name.replace("GeForce ", "") : slug} = ${fmtCny(state.customPrices[slug])}`);
  };
  window.__pmReset = (slug) => {
    delete state.customPrices[slug];
    saveState();
    renderActiveTab();
    renderPriceManager();
    showToast("已恢复该设备默认价");
  };
  window.__pmResetAll = () => {
    if (!pmConfirmResetAll) { pmConfirmResetAll = true; renderPriceManager(); return; }
    state.customPrices = {};
    pmConfirmResetAll = false;
    saveState();
    renderActiveTab();
    renderPriceManager();
    showToast("已清空全部自定义价格");
  };
  window.__pmCopyJson = () => {
    const ta = document.getElementById("pmIoText");
    if (!ta) return;
    ta.select();
    try { navigator.clipboard.writeText(ta.value); showToast("已复制改价 JSON"); }
    catch { document.execCommand("copy"); showToast("已复制改价 JSON"); }
  };
  window.__pmImportJson = () => {
    const ta = document.getElementById("pmIoText");
    if (!ta) return;
    try {
      const obj = JSON.parse(ta.value || "{}");
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("格式无效");
      const clean = {};
      Object.entries(obj).forEach(([k, v]) => {
        const n = Number(v);
        if (n > 0 && isFinite(n) && findDeviceBySlug(k)) clean[k] = Math.round(n * 100) / 100;
      });
      state.customPrices = clean;
      saveState();
      renderActiveTab();
      renderPriceManager();
      showToast(`已导入 ${Object.keys(clean).length} 款设备价格`);
    } catch {
      showToast("JSON 格式有误，请检查后重试");
    }
  };
  window.__setCustomPrice = (slug, btn) => {
    const inp = btn.parentElement.querySelector(`[data-pinput="${slug}"]`);
    const v = Number(inp.value);
    if (v > 0) {
      state.customPrices[slug] = Math.round(v * 100) / 100;
      const found = findDeviceBySlug(slug);
      saveState();
      renderActiveTab();
      showToast(`已全站同步：${found ? found.dev.name.replace("GeForce ", "") : slug} = ${fmtCny(state.customPrices[slug])}`);
    }
  };
  window.__clearCustomPrice = (slug) => {
    delete state.customPrices[slug];
    saveState();
    renderActiveTab();
    showToast("已恢复默认参考价并全站同步");
  };

  function init() {
    // 填充预设下拉框
    const opts = DATA.tier_presets.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
    document.getElementById("quickTier").innerHTML = opts;
    document.getElementById("setPreset").innerHTML = opts;
    document.getElementById("snapshotLabel").textContent = `数据快照：${DATA.meta.updated_at} · USD/CNY ${DATA.meta.usd_cny}`;

    // 导航
    document.querySelectorAll(".tab-btn, .bnav-btn").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab));
    });
    // 快捷条
    document.querySelectorAll("[data-elec]").forEach((b) => {
      b.addEventListener("click", () => {
        state.elecEnabled = b.dataset.elec === "1";
        saveState();
        renderActiveTab();
      });
    });
    document.querySelectorAll("[data-pmode]").forEach((b) => {
      b.addEventListener("click", () => {
        state.priceMode = b.dataset.pmode;
        saveState();
        renderActiveTab();
      });
    });
    document.getElementById("quickTier").addEventListener("change", (e) => {
      state.presetId = e.target.value;
      saveState();
      renderActiveTab();
    });
    document.getElementById("quickScenario").addEventListener("change", (e) => {
      state.scenario = e.target.value;
      saveState();
      renderActiveTab();
    });
    document.getElementById("quickMinMonth").addEventListener("change", (e) => {
      state.minGpuMonth = Math.max(0, Number(e.target.value) || 0);
      state.gpuLimit = 500;
      saveState();
      renderActiveTab();
    });
    document.getElementById("btnExcludeFork").addEventListener("click", () => {
      state.excludeForkInvalid = !state.excludeForkInvalid;
      state.gpuLimit = 500;
      saveState();
      renderActiveTab();
    });
    document.getElementById("btnOpenPriceManager").addEventListener("click", () => openPriceManager());
    document.getElementById("btnSettingsToPriceMgr").addEventListener("click", () => { closeSettings(); openPriceManager(); });
    document.getElementById("btnClosePriceEdit").addEventListener("click", closePriceEditor);
    document.getElementById("priceEditModal").addEventListener("click", (e) => {
      if (e.target.id === "priceEditModal") closePriceEditor();
    });
    document.getElementById("btnClosePriceMgr").addEventListener("click", closePriceManager);
    document.getElementById("priceManagerModal").addEventListener("click", (e) => {
      if (e.target.id === "priceManagerModal") closePriceManager();
    });
    // 弹窗
    document.getElementById("btnOpenSettings").addEventListener("click", openSettings);
    document.getElementById("btnCloseSettings").addEventListener("click", closeSettings);
    document.getElementById("settingsModal").addEventListener("click", (e) => {
      if (e.target.id === "settingsModal") closeSettings();
    });
    document.getElementById("setPreset").addEventListener("change", (e) => {
      state.presetId = e.target.value;
      syncSettingsForm();
    });
    document.getElementById("setBaseKwh").addEventListener("input", updateTierPreview);
    document.getElementById("btnSaveSettings").addEventListener("click", () => {
      state.presetId = document.getElementById("setPreset").value;
      state.baseKwh = Math.max(0, Number(document.getElementById("setBaseKwh").value) || 0);
      if (state.presetId === "custom") {
        state.customTier = {
          t1: Number(document.getElementById("setT1").value) || 0.5,
          t2: Number(document.getElementById("setT2").value) || 0.55,
          t3: Number(document.getElementById("setT3").value) || 0.85,
          lim1: Number(document.getElementById("setLim1").value) || 240,
          lim2: Number(document.getElementById("setLim2").value) || 400,
        };
      }
      state.gpuOverheadW = Math.max(0, Number(document.getElementById("setGpuOverhead").value) || 0);
      state.cpuOverheadW = Math.max(0, Number(document.getElementById("setCpuOverhead").value) || 0);
      state.gpuPlatformCost = Math.max(0, Number(document.getElementById("setGpuPlat").value) || 0);
      state.cpuPlatformCost = Math.max(0, Number(document.getElementById("setCpuPlat").value) || 0);
      state.residualPct = Math.max(0, Math.min(90, Number(document.getElementById("setResidual").value) || 0));
      state.minGpuMonth = Math.max(0, Number(document.getElementById("setMinGpuMonth").value) || 0);
      state.excludeForkInvalid = document.getElementById("setExcludeFork").value === "1";
      saveState();
      closeSettings();
      renderActiveTab();
    });
    document.getElementById("btnRefreshLive").addEventListener("click", refreshLiveRates);

    function applyHashRoute() {
      const h = (location.hash || "").replace(/^#/, "");
      if (h === "fork/prl") {
        openForkPage(true);
      } else if (h.startsWith("coin/")) {
        const tk = decodeURIComponent(h.slice(5));
        if (DATA.coins[tk]) { openCoinDetail(tk, true); return; }
        switchTab("coins", true);
      } else {
        switchTab(state.tab, true);
      }
    }
    window.addEventListener("hashchange", applyHashRoute);
    applyHashRoute();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
