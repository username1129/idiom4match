/* =========================================================
   成语消消乐 · 游戏逻辑
   词库：data.js（全部四字成语索引 + 词频权重）
   详情：details/detail-XXX.js（按需加载）
   ========================================================= */

(() => {
  "use strict";

  const DB = window.IDIOM_DB;
  if (
    !DB ||
    !Array.isArray(DB.words) ||
    !Array.isArray(DB.pinyin) ||
    !Array.isArray(DB.weights) ||
    DB.words.length !== DB.weights.length
  ) {
    document.body.innerHTML =
      '<main style="font-family:serif;padding:4rem;text-align:center">' +
      "<h1>词库未能就绪</h1><p>缺少或无法读取 data.js，请先运行 scripts/build_data.py。</p></main>";
    return;
  }

  const WORDS = DB.words;
  const PINYIN = DB.pinyin;
  const WEIGHTS = DB.weights;
  const TOTAL_IDIOMS = DB.count || WORDS.length;
  const DETAIL_CHUNK_SIZE = DB.chunkSize || 1000;
  const TOTAL_BOARD_IDIOMS = 12;
  const ROW_SIZE = 8;
  const MAX_HINTS = 3;
  const RECENT_GAMES_LIMIT = 30;
  const SPEED_BONUS_MAX = 100;
  const SPEED_BONUS_DECAY_PER_SECOND = 6;

  const DIFFICULTIES = [
    {
      name: "轻松",
      multiplier: 0.8,
      bias: 1.35,
      description: "常见成语更多 · 得分 ×0.8",
    },
    {
      name: "闲适",
      multiplier: 0.9,
      bias: 1.15,
      description: "略偏常见 · 得分 ×0.9",
    },
    {
      name: "标准",
      multiplier: 1.0,
      bias: 1.0,
      description: "均衡词频 · 得分 ×1.0",
    },
    {
      name: "挑战",
      multiplier: 1.5,
      bias: 0.72,
      description: "生僻成语增加 · 得分 ×1.5",
    },
    {
      name: "大师",
      multiplier: 2.0,
      bias: 0.5,
      description: "大量生僻成语 · 得分 ×2.0",
    },
  ];

  const WORD_INDEX = new Map();
  for (let index = 0; index < WORDS.length; index += 1) {
    WORD_INDEX.set(WORDS[index], index);
  }

  const STORAGE_KEYS = {
    best: "idiom-match.best-score",
    sound: "idiom-match.sound-on",
    records: "idiom-match.records.v1",
    recent: "idiom-match.recent-games.v1",
    difficulty: "idiom-match.difficulty",
  };

  const ORDINALS = [
    "壹", "贰", "叁", "肆", "伍", "陆",
    "柒", "捌", "玖", "拾", "拾壹", "拾贰",
  ];

  const ICON_X = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>`;
  const ICON_REPLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.1"></path><path d="M20 5.5V11h-5.5"></path></svg>`;
  const ICON_HOME = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 10 8-6 8 6"></path><path d="M6.5 9v10h11V9"></path><path d="M10 19v-5h4v5"></path></svg>`;
  const ICON_LEFT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"></path></svg>`;
  const ICON_RIGHT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"></path></svg>`;
  const ICON_SEARCH = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m15.5 15.5 4.5 4.5"></path></svg>`;

  const el = {
    homeView: document.getElementById("homeView"),
    gameView: document.getElementById("gameView"),
    brandLink: document.getElementById("brandLink"),
    startBtn: document.getElementById("startBtn"),
    startBtnLabel: document.getElementById("startBtnLabel"),
    homeRecordsBtn: document.getElementById("homeRecordsBtn"),
    homeRecordCount: document.getElementById("homeRecordCount"),
    homeIdiomCount: document.getElementById("homeIdiomCount"),
    homeIdiomStat: document.getElementById("homeIdiomStat"),
    homeCollected: document.getElementById("homeCollected"),
    homeBestScore: document.getElementById("homeBestScore"),
    homeBestNote: document.getElementById("homeBestNote"),
    difficultyPicker: document.getElementById("difficultyPicker"),
    difficultyRange: document.getElementById("difficultyRange"),
    difficultyName: document.getElementById("difficultyName"),
    difficultyMultiplier: document.getElementById("difficultyMultiplier"),
    difficultyDescription: document.getElementById("difficultyDescription"),
    hudMultiplier: document.getElementById("hudMultiplier"),
    homeBtn: document.getElementById("homeBtn"),
    helpBtn: document.getElementById("helpBtn"),
    soundBtn: document.getElementById("soundBtn"),
    recordsBtn: document.getElementById("recordsBtn"),
    restartBtn: document.getElementById("restartBtn"),
    footerHelpBtn: document.getElementById("footerHelpBtn"),
    footerRecordsBtn: document.getElementById("footerRecordsBtn"),
    board: document.getElementById("board"),
    score: document.getElementById("scoreValue"),
    solvedValue: document.getElementById("solvedValue"),
    solvedCounter: document.getElementById("solvedCounter"),
    progressTrack: document.getElementById("progressTrack"),
    progressFill: document.getElementById("progressFill"),
    timer: document.getElementById("timerValue"),
    hintBtn: document.getElementById("hintBtn"),
    hintCount: document.getElementById("hintCount"),
    hintStrip: document.getElementById("hintStrip"),
    hintText: document.getElementById("hintText"),
    hintClose: document.getElementById("hintClose"),
    selectionStatus: document.getElementById("selectionStatus"),
    clearBtn: document.getElementById("clearBtn"),
    surrenderBtn: document.getElementById("surrenderBtn"),
    comboBadge: document.getElementById("comboBadge"),
    comboValue: document.getElementById("comboValue"),
    solvedGrid: document.getElementById("solvedGrid"),
    answerSection: document.getElementById("answerSection"),
    answerGrid: document.getElementById("answerGrid"),
    answerCounter: document.getElementById("answerCounter"),
    toast: document.getElementById("toast"),
    live: document.getElementById("liveRegion"),
    overlay: document.getElementById("overlay"),
    backdrop: document.getElementById("overlayBackdrop"),
    dialog: document.getElementById("dialog"),
  };

  const state = {
    view: "home",
    hasGame: false,
    idioms: [],
    tiles: [],
    selected: [],
    solved: [],
    solvedSet: new Set(),
    score: 0,
    combo: 0,
    maxCombo: 0,
    errors: 0,
    attempts: 0,
    hints: MAX_HINTS,
    busy: false,
    gameOver: false,
    started: false,
    elapsed: 0,
    timerStart: 0,
    timerRunning: false,
    timerId: null,
    lastClearElapsed: 0,
    lastIntervalMs: 0,
    lastSpeedBonus: 0,
    lastSpeedPoints: 0,
    hintTileIndex: -1,
    hintTimeout: null,
    hintRequest: 0,
    soundOn: true,
    detailRequest: 0,
    recordsSearch: "",
    recordsLimit: 80,
    recentGames: [],
    recentWords: new Set(),
    selectedDifficulty: 3,
    gameDifficulty: 3,
    surrendered: false,
    bestScore: 0,
  };

  const overlayState = {
    open: false,
    type: "",
    lastFocus: null,
    onClose: null,
    token: 0,
    detailContext: null,
  };

  let toastTimer = null;
  let hintHideTimer = null;
  let recordsSaveTimer = null;
  let records = new Map();
  let recordsTotal = 0;

  const detailCache = new Map();
  const detailPromises = new Map();

  /* ---------- 小工具 ---------- */

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => {
      switch (character) {
        case "&": return "&amp;";
        case "<": return "&lt;";
        case ">": return "&gt;";
        case '"': return "&quot;";
        default: return "&#39;";
      }
    });
  }

  function formatText(value) {
    return escapeHtml(value).replace(/\n/g, "<br>");
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function truncate(text, length) {
    const characters = Array.from(String(text || ""));
    return characters.length > length
      ? `${characters.slice(0, length).join("")}…`
      : characters.join("");
  }

  function formatScore(value) {
    return String(value).padStart(3, "0");
  }

  function formatNumber(value) {
    return Number(value).toLocaleString("zh-CN");
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function speedBonusFor(intervalMs) {
    const seconds = Math.max(0, intervalMs / 1000);
    return {
      seconds,
      bonus: Math.max(
        0,
        Math.round(SPEED_BONUS_MAX - seconds * SPEED_BONUS_DECAY_PER_SECOND)
      ),
    };
  }

  function formatRecordDate(timestamp) {
    try {
      const date = new Date(timestamp);
      return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
    } catch (error) {
      return "";
    }
  }

  function readStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch (error) {
      /* 存储空间不足或不可用时，游戏仍可继续。 */
    }
  }

  function announce(message) {
    el.live.textContent = "";
    window.setTimeout(() => {
      el.live.textContent = message;
    }, 30);
  }

  function showToast(message, type = "", duration = 2400) {
    window.clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.className = `toast${type ? ` is-${type}` : ""}`;
    void el.toast.offsetWidth;
    el.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      el.toast.classList.remove("is-visible");
    }, duration);
  }

  function makeIdiom(index) {
    const word = WORDS[index];
    return {
      index,
      word,
      pinyin: PINYIN[index] || "拼音暂缺",
      key: Array.from(word).sort().join(""),
    };
  }

  function normalizeSearch(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, "");
  }

  /* ---------- 音效 ---------- */

  const Sound = {
    context: null,

    ensure() {
      if (!state.soundOn) return null;
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return null;
        if (!this.context) this.context = new AudioContextClass();
        if (this.context.state === "suspended") this.context.resume().catch(() => {});
        return this.context;
      } catch (error) {
        return null;
      }
    },

    tone(frequency, duration, options = {}) {
      const context = this.ensure();
      if (!context) return;
      const { delay = 0, gain = 0.045, type = "sine", endFrequency = frequency } = options;
      try {
        const start = context.currentTime + delay;
        const oscillator = context.createOscillator();
        const volume = context.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, start);
        oscillator.frequency.exponentialRampToValueAtTime(
          Math.max(40, endFrequency),
          start + duration
        );
        volume.gain.setValueAtTime(0.0001, start);
        volume.gain.exponentialRampToValueAtTime(gain, start + 0.018);
        volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(volume);
        volume.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.03);
      } catch (error) {
        /* 忽略音频自动化的极少数失败。 */
      }
    },

    select(order) {
      const notes = [523.25, 587.33, 659.25, 783.99];
      this.tone(notes[Math.min(order, 3)], 0.17, { type: "sine", gain: 0.032 });
    },

    deselect() {
      this.tone(392, 0.1, { type: "sine", gain: 0.018, endFrequency: 330 });
    },

    match(combo) {
      const lift = Math.min(combo - 1, 4) * 22;
      [523.25, 659.25, 783.99, 1046.5].forEach((note, index) => {
        this.tone(note + lift, 0.34, {
          delay: index * 0.065,
          type: "sine",
          gain: 0.036,
        });
      });
      this.tone(261.63, 0.5, { type: "triangle", gain: 0.028 });
    },

    hint() {
      this.tone(880, 0.22, { type: "sine", gain: 0.026 });
      this.tone(1174.66, 0.3, { delay: 0.13, type: "sine", gain: 0.023 });
    },

    error() {
      this.tone(196, 0.22, { type: "triangle", gain: 0.028, endFrequency: 130 });
      this.tone(147, 0.22, { delay: 0.09, type: "sine", gain: 0.02 });
    },

    win() {
      const melody = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      melody.forEach((note, index) => {
        this.tone(note, 0.52, {
          delay: index * 0.105,
          type: "sine",
          gain: 0.035,
        });
      });
      [261.63, 329.63, 392].forEach((note, index) => {
        this.tone(note, 0.8, {
          delay: index * 0.04,
          type: "triangle",
          gain: 0.022,
        });
      });
    },
  };

  /* ---------- 记录存储 ---------- */

  function loadRecords() {
    const raw = readStorage(STORAGE_KEYS.records, "");
    if (!raw) return new Map();

    try {
      const parsed = JSON.parse(raw);
      const map = new Map();
      Object.entries(parsed).forEach(([word, value]) => {
        if (!WORD_INDEX.has(word) || !Array.isArray(value)) return;
        const count = Math.max(0, Number(value[0]) || 0);
        const first = Number(value[1]) || 0;
        const last = Number(value[2]) || first;
        if (count > 0) map.set(word, { count, first, last });
      });
      return map;
    } catch (error) {
      return new Map();
    }
  }

  function saveRecords() {
    window.clearTimeout(recordsSaveTimer);
    const packed = {};
    records.forEach((record, word) => {
      packed[word] = [record.count, record.first, record.last];
    });
    writeStorage(STORAGE_KEYS.records, JSON.stringify(packed));
  }

  function scheduleRecordsSave() {
    window.clearTimeout(recordsSaveTimer);
    recordsSaveTimer = window.setTimeout(saveRecords, 220);
  }

  function recordEliminated(idiom) {
    const now = Date.now();
    const existing = records.get(idiom.word);
    if (existing) {
      existing.count += 1;
      existing.last = now;
    } else {
      records.set(idiom.word, { count: 1, first: now, last: now });
    }
    recordsTotal += 1;
    scheduleRecordsSave();
    updateRecordCounts();
  }

  function updateRecordCounts() {
    const count = records.size;
    const label = formatNumber(count);
    if (el.homeRecordCount) el.homeRecordCount.textContent = label;
    if (el.homeCollected) el.homeCollected.textContent = label;
    el.recordsBtn.setAttribute("aria-label", `查看成语记录，已收录 ${label} 则`);
    el.recordsBtn.setAttribute("title", `成语记录 · 已收录 ${label} 则`);
  }

  /* ---------- 最近对局：30 局内不重复 ---------- */

  function loadRecentGames() {
    const raw = readStorage(STORAGE_KEYS.recent, "");
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (group) =>
            Array.isArray(group) &&
            group.length === TOTAL_BOARD_IDIOMS &&
            group.every((word) => typeof word === "string" && WORD_INDEX.has(word))
        )
        .slice(-RECENT_GAMES_LIMIT);
    } catch (error) {
      return [];
    }
  }

  function rebuildRecentWords() {
    const words = new Set();
    state.recentGames.forEach((group) => {
      group.forEach((word) => words.add(word));
    });
    state.recentWords = words;
  }

  function rememberGame(idioms) {
    state.recentGames.push(idioms.map((idiom) => idiom.word));
    if (state.recentGames.length > RECENT_GAMES_LIMIT) {
      state.recentGames.shift();
    }
    rebuildRecentWords();
    writeStorage(STORAGE_KEYS.recent, JSON.stringify(state.recentGames));
  }

  /* ---------- 计时 ---------- */

  function getElapsed() {
    if (!state.started) return 0;
    if (!state.timerRunning) return state.elapsed;
    return state.elapsed + (performance.now() - state.timerStart);
  }

  function updateTimerDisplay() {
    el.timer.textContent = formatTime(getElapsed());
  }

  function syncTimer() {
    const shouldRun =
      state.view === "game" &&
      state.started &&
      !state.gameOver &&
      !overlayState.open &&
      !document.hidden;

    if (shouldRun && !state.timerRunning) {
      state.timerStart = performance.now();
      state.timerRunning = true;
      window.clearInterval(state.timerId);
      state.timerId = window.setInterval(updateTimerDisplay, 250);
      updateTimerDisplay();
      return;
    }

    if (!shouldRun && state.timerRunning) {
      state.elapsed += performance.now() - state.timerStart;
      state.timerRunning = false;
      window.clearInterval(state.timerId);
      state.timerId = null;
      updateTimerDisplay();
    }
  }

  function startClock() {
    if (state.started || state.gameOver) return;
    state.started = true;
    state.elapsed = 0;
    syncTimer();
  }

  /* ---------- 首页 / 对局视图 ---------- */

  function updateStartLabel() {
    if (!state.hasGame) {
      el.startBtnLabel.textContent = "开始游戏";
    } else if (state.gameOver) {
      el.startBtnLabel.textContent = "再来一局";
    } else {
      el.startBtnLabel.textContent = "继续游戏";
    }
  }

  function formatMultiplier(value) {
    return Number(value).toFixed(1);
  }

  function difficultyAt(level) {
    return DIFFICULTIES[Math.min(DIFFICULTIES.length, Math.max(1, level)) - 1];
  }

  function loadDifficulty() {
    const saved = Number(readStorage(STORAGE_KEYS.difficulty, "3"));
    return Number.isInteger(saved) && saved >= 1 && saved <= DIFFICULTIES.length
      ? saved
      : 3;
  }

  function updateDifficultyUI() {
    const locked = state.hasGame && !state.gameOver;
    const level = locked ? state.gameDifficulty : state.selectedDifficulty;
    const difficulty = difficultyAt(level);
    const gameDifficulty = difficultyAt(state.gameDifficulty);
    const progress = ((level - 1) / (DIFFICULTIES.length - 1)) * 100;

    el.difficultyRange.value = String(level);
    el.difficultyRange.disabled = locked;
    el.difficultyRange.style.setProperty("--range-progress", `${progress}%`);
    el.difficultyName.textContent = difficulty.name;
    el.difficultyMultiplier.textContent = `×${formatMultiplier(difficulty.multiplier)}`;
    el.difficultyPicker.classList.toggle("is-locked", locked);
    el.difficultyRange.setAttribute(
      "aria-label",
      `选择难度，${difficulty.name}，得分倍率 ${formatMultiplier(difficulty.multiplier)}${
        locked ? "，本局进行中不可更改" : ""
      }`
    );
    el.difficultyDescription.textContent = locked
      ? "本局难度已锁定 · 完成本局后可更改"
      : difficulty.description;
    el.hudMultiplier.textContent = `×${formatMultiplier(gameDifficulty.multiplier)}`;
  }

  function updateHomeStats() {
    const total = formatNumber(TOTAL_IDIOMS);
    el.homeIdiomCount.textContent = total;
    el.homeIdiomStat.textContent = total;
    updateRecordCounts();
    updateBestScoreUI();
  }

  function updateBestScoreUI() {
    if (state.bestScore > 0) {
      el.homeBestScore.textContent = formatNumber(state.bestScore);
      el.homeBestNote.textContent = "分";
    } else {
      el.homeBestScore.textContent = "—";
      el.homeBestNote.textContent = "完成一局后记录";
    }
  }

  function updateView() {
    const isHome = state.view === "home";
    document.body.classList.toggle("view-home", isHome);
    document.body.classList.toggle("view-game", !isHome);
    el.homeView.hidden = !isHome;
    el.gameView.hidden = isHome;
    el.homeBtn.hidden = isHome;
    el.restartBtn.hidden = isHome;
    el.helpBtn.hidden = !isHome;
    el.recordsBtn.hidden = false;
    const skipLink = document.querySelector(".skip-link");
    if (skipLink) {
      skipLink.href = isHome ? "#homeView" : "#board";
      skipLink.textContent = isHome ? "跳到开始游戏" : "跳到棋盘";
    }
    updateStartLabel();
    updateHomeStats();
    updateDifficultyUI();
    syncTimer();
  }

  function showHome() {
    state.view = "home";
    updateView();
    window.scrollTo({ top: 0, behavior: "smooth" });
    announce("已回到首页。");
  }

  function showGame() {
    if (!state.hasGame || state.gameOver) {
      startGame();
      return;
    }
    state.view = "game";
    updateView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleStart() {
    if (state.hasGame && !state.gameOver) {
      showGame();
    } else {
      startGame();
    }
  }

  /* ---------- 棋盘生成 ---------- */

  function weightedOrder() {
    const order = new Array(WORDS.length);
    const keys = new Float64Array(WORDS.length);
    const bias = difficultyAt(state.gameDifficulty).bias;

    for (let index = 0; index < WORDS.length; index += 1) {
      order[index] = index;
      const weight = Math.pow(Math.max(1, WEIGHTS[index]), bias);
      keys[index] = Math.log(Math.max(1e-12, Math.random())) / weight;
    }

    order.sort((left, right) => keys[right] - keys[left]);
    return order;
  }

  function chooseBoardIdioms(excludedWords = new Set()) {
    const order = weightedOrder();
    const chosen = [];
    const used = new Set();

    for (const index of order) {
      const word = WORDS[index];
      if (excludedWords.has(word)) continue;
      let conflict = false;
      for (const character of word) {
        if (used.has(character)) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      chosen.push(index);
      for (const character of word) used.add(character);
      if (chosen.length === TOTAL_BOARD_IDIOMS) break;
    }

    if (chosen.length < TOTAL_BOARD_IDIOMS) {
      const fallback = Array.from({ length: WORDS.length }, (_, index) => index);
      shuffle(fallback);
      for (const index of fallback) {
        if (chosen.includes(index)) continue;
        const word = WORDS[index];
        if (excludedWords.has(word)) continue;
        let conflict = false;
        for (const character of word) {
          if (used.has(character)) {
            conflict = true;
            break;
          }
        }
        if (conflict) continue;
        chosen.push(index);
        for (const character of word) used.add(character);
        if (chosen.length === TOTAL_BOARD_IDIOMS) break;
      }
    }

    if (chosen.length !== TOTAL_BOARD_IDIOMS) {
      throw new Error("无法生成互不冲突的棋局");
    }

    return chosen.map(makeIdiom);
  }

  function chooseBoardWithHistory() {
    try {
      return chooseBoardIdioms(state.recentWords);
    } catch (error) {
      // 极端情况下（历史与字符约束同时把可选集合压得太小），
      // 逐局放宽最早的历史记录，保证仍然能开出一局。
      while (state.recentGames.length > 0) {
        state.recentGames.shift();
        rebuildRecentWords();
        try {
          return chooseBoardIdioms(state.recentWords);
        } catch (innerError) {
          /* 继续放宽 */
        }
      }
      return chooseBoardIdioms(new Set());
    }
  }

  function buildTiles(idioms) {
    const tiles = [];
    idioms.forEach((idiom, idiomIndex) => {
      Array.from(idiom.word).forEach((character) => {
        tiles.push({
          char: character,
          idiomIndex,
          solved: false,
          element: null,
        });
      });
    });
    return shuffle(tiles);
  }

  function startGame() {
    closeOverlay({ restoreFocus: false, immediate: true });
    window.clearTimeout(hintHideTimer);
    window.clearTimeout(state.hintTimeout);

    state.hintRequest += 1;
    state.detailRequest += 1;
    state.gameDifficulty = state.selectedDifficulty;
    state.hints = MAX_HINTS;
    state.selected = [];
    state.solved = [];
    state.solvedSet = new Set();
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.errors = 0;
    state.attempts = 0;
    state.busy = false;
    state.gameOver = false;
    state.surrendered = false;
    state.started = false;
    state.elapsed = 0;
    state.timerRunning = false;
    state.timerStart = 0;
    state.lastClearElapsed = 0;
    state.lastIntervalMs = 0;
    state.lastSpeedBonus = 0;
    state.lastSpeedPoints = 0;
    window.clearInterval(state.timerId);
    state.timerId = null;
    state.hintTileIndex = -1;

    try {
      state.idioms = chooseBoardWithHistory();
    } catch (error) {
      showToast("这一局没有排成，请再试一次", "error", 2600);
      return;
    }

    state.tiles = buildTiles(state.idioms);
    state.hasGame = true;
    state.view = "game";
    rememberGame(state.idioms);

    el.answerSection.hidden = true;
    el.answerGrid.innerHTML = "";
    const surrenderLabel = el.surrenderBtn.querySelector("span");
    if (surrenderLabel) surrenderLabel.textContent = "投降";
    el.surrenderBtn.classList.remove("is-answer-link");
    el.surrenderBtn.setAttribute("aria-label", "投降并查看答案");
    el.surrenderBtn.hidden = false;

    renderBoard();
    renderSolvedGrid(-1);
    resetHud();
    hideHintStrip();
    updateTimerDisplay();
    el.timer.textContent = "00:00";
    updateSelectionStatus();
    updateView();
    window.scrollTo({ top: 0, behavior: "smooth" });
    announce("新的一局开始了。棋盘上有四十八个汉字，请找出十二则成语。");
  }

  function renderBoard() {
    el.board.innerHTML = "";
    const fragment = document.createDocumentFragment();

    state.tiles.forEach((tile, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tile";
      button.dataset.index = String(index);
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-label", `汉字「${tile.char}」，未选中`);
      button.innerHTML =
        `<span class="tile-char">${escapeHtml(tile.char)}</span>` +
        `<span class="tile-order" aria-hidden="true"></span>`;
      button.addEventListener("click", () => selectTile(index));
      tile.element = button;
      fragment.appendChild(button);
    });

    el.board.appendChild(fragment);
  }

  function resetHud() {
    el.score.textContent = formatScore(0);
    el.solvedValue.textContent = "0";
    el.solvedCounter.textContent = `0 / ${TOTAL_BOARD_IDIOMS}`;
    el.progressFill.style.width = "0%";
    el.progressTrack.setAttribute("aria-valuenow", "0");
    el.comboBadge.hidden = true;
    el.hintCount.textContent = String(MAX_HINTS);
    el.hintBtn.disabled = false;
    el.hintBtn.setAttribute("aria-label", `提示，剩余 ${MAX_HINTS} 次`);
    el.clearBtn.disabled = true;
  }

  /* ---------- 选择与判定 ---------- */

  function selectTile(index) {
    if (state.busy || state.gameOver) return;
    const tile = state.tiles[index];
    if (!tile || tile.solved || !tile.element) return;

    if (!state.started) startClock();

    const selectedPosition = state.selected.indexOf(index);
    if (selectedPosition !== -1) {
      state.selected.splice(selectedPosition, 1);
      tile.element.classList.remove("is-selected");
      tile.element.setAttribute("aria-pressed", "false");
      tile.element.setAttribute("aria-label", `汉字「${tile.char}」，未选中`);
      Sound.deselect();
      updateSelectionStatus();
      announce(`已取消「${tile.char}」。当前已选 ${state.selected.length} 个字。`);
      return;
    }

    if (state.selected.length >= 4) return;

    if (tile.element.classList.contains("is-hint")) {
      tile.element.classList.remove("is-hint");
      if (state.hintTileIndex === index) state.hintTileIndex = -1;
    }

    state.selected.push(index);
    tile.element.classList.add("is-selected");
    tile.element.setAttribute("aria-pressed", "true");
    Sound.select(state.selected.length - 1);
    updateSelectionStatus();
    announce(
      `已选择「${tile.char}」，第 ${state.selected.length} 个，共 ${state.selected.length} 个字。`
    );

    if (state.selected.length === 4) {
      state.busy = true;
      el.clearBtn.disabled = true;
      window.setTimeout(validateSelection, 230);
    }
  }

  function updateSelectionStatus() {
    const count = state.selected.length;
    el.selectionStatus.innerHTML = `已选 <strong>${count}</strong> / 4`;
    el.clearBtn.disabled = count === 0 || state.busy;

    state.tiles.forEach((tile, index) => {
      if (!tile.element || tile.solved) return;
      const order = state.selected.indexOf(index);
      const badge = tile.element.querySelector(".tile-order");
      if (order === -1) {
        tile.element.classList.remove("is-selected");
        if (badge) badge.textContent = "";
        if (!tile.element.classList.contains("is-matched")) {
          tile.element.setAttribute("aria-pressed", "false");
          tile.element.setAttribute("aria-label", `汉字「${tile.char}」，未选中`);
        }
      } else {
        tile.element.classList.add("is-selected");
        tile.element.setAttribute("aria-pressed", "true");
        tile.element.setAttribute(
          "aria-label",
          `汉字「${tile.char}」，已选，第 ${order + 1} 个`
        );
        if (badge) badge.textContent = String(order + 1);
      }
    });
  }

  function clearSelection() {
    if (state.busy) return;
    state.selected.forEach((index) => {
      const tile = state.tiles[index];
      if (tile?.element) {
        tile.element.classList.remove("is-selected");
        tile.element.setAttribute("aria-pressed", "false");
        tile.element.setAttribute("aria-label", `汉字「${tile.char}」，未选中`);
      }
    });
    state.selected = [];
    updateSelectionStatus();
    announce("已清空选择。");
  }

  function validateSelection() {
    if (state.gameOver || state.surrendered) {
      state.busy = false;
      updateSelectionStatus();
      return;
    }
    if (state.selected.length !== 4) {
      state.busy = false;
      updateSelectionStatus();
      return;
    }

    const selectedTiles = state.selected.map((index) => state.tiles[index]);
    const selectedKey = selectedTiles
      .map((tile) => tile.char)
      .sort()
      .join("");

    let idiomIndex = -1;
    for (let index = 0; index < state.idioms.length; index += 1) {
      if (state.solvedSet.has(index)) continue;
      if (state.idioms[index].key === selectedKey) {
        idiomIndex = index;
        break;
      }
    }

    state.attempts += 1;

    if (idiomIndex !== -1) {
      completeIdiom(idiomIndex, selectedTiles);
    } else {
      rejectSelection();
    }
  }

  function completeIdiom(idiomIndex, selectedTiles) {
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);

    const clearElapsed = getElapsed();
    const intervalMs = Math.max(0, clearElapsed - state.lastClearElapsed);
    state.lastClearElapsed = clearElapsed;
    const speed = speedBonusFor(intervalMs);
    const difficultyMultiplier = difficultyAt(state.gameDifficulty).multiplier;
    const comboBonus = Math.max(0, state.combo - 1) * 30;
    const basePoints = Math.round((100 + comboBonus) * difficultyMultiplier);
    const speedPoints = Math.round(speed.bonus * difficultyMultiplier);
    const gained = basePoints + speedPoints;
    state.lastIntervalMs = intervalMs;
    state.lastSpeedBonus = speed.bonus;
    state.lastSpeedPoints = speedPoints;
    state.score += gained;

    const idiom = state.idioms[idiomIndex];
    state.solvedSet.add(idiomIndex);
    state.solved.push(idiom);
    const solvedNumber = state.solved.length;

    recordEliminated(idiom);

    selectedTiles.forEach((tile, index) => {
      tile.solved = true;
      tile.element.classList.remove("is-selected", "is-hint");
      tile.element.classList.add("is-matched");
      tile.element.disabled = true;
      tile.element.setAttribute("aria-pressed", "false");
      tile.element.setAttribute("aria-label", `已消除的汉字「${tile.char}」`);
      tile.element.style.animationDelay = `${index * 45}ms`;
      spawnParticles(tile.element);
    });

    state.selected = [];
    // 消除动画只负责视觉收尾，不再锁住下一轮操作：
    // 四枚棋子已经禁用，剩余棋子可立即继续点选。
    state.busy = solvedNumber === TOTAL_BOARD_IDIOMS;
    hideHintStrip();
    spawnScoreFloat(selectedTiles, gained, speedPoints, speed.seconds);
    Sound.match(state.combo);
    updateHud(gained);
    updateSelectionStatus();
    renderSolvedGrid(solvedNumber - 1);

    announce(
      `消得成语「${idiom.word}」，加 ${gained} 分，其中速度奖励 ${speedPoints} 分。已消除 ${solvedNumber} 则，共十二则。`
    );

    window.setTimeout(() => {
      selectedTiles.forEach((tile) => {
        tile.element.classList.remove("is-matched");
        tile.element.classList.add("is-gone");
        tile.element.style.animationDelay = "";
      });

      const active = document.activeElement;
      if (selectedTiles.some((tile) => tile.element === active)) {
        const nextTile = state.tiles.find(
          (tile) => !tile.solved && tile.element && !tile.element.disabled
        );
        nextTile?.element.focus({ preventScroll: true });
      }

      if (solvedNumber === TOTAL_BOARD_IDIOMS) {
        finishGame();
      }
    }, 760);
  }

  function rejectSelection() {
    state.combo = 0;
    state.errors += 1;
    el.comboBadge.hidden = true;
    Sound.error();

    state.selected.forEach((index) => {
      state.tiles[index].element.classList.add("is-wrong");
    });

    showToast("四字未成一句，再想一想", "error", 1850);

    const active = document.activeElement;
    const firstSelected = state.selected[0];
    const keepFocus = active && state.tiles.some((tile) => tile.element === active);
    if (!keepFocus && state.tiles[firstSelected]?.element) {
      state.tiles[firstSelected].element.focus({ preventScroll: true });
    }

    announce("这四个字还不能组成场上的成语，已清空选择。");

    window.setTimeout(() => {
      state.selected.forEach((index) => {
        const tile = state.tiles[index];
        tile.element.classList.remove("is-wrong", "is-selected");
        tile.element.setAttribute("aria-pressed", "false");
        tile.element.setAttribute("aria-label", `汉字「${tile.char}」，未选中`);
      });
      state.selected = [];
      state.busy = false;
      updateSelectionStatus();
      updateHud(0);
    }, 650);
  }

  function updateHud(gained = 0) {
    el.score.textContent = formatScore(state.score);
    if (gained > 0) {
      el.score.classList.remove("is-bumping");
      void el.score.offsetWidth;
      el.score.classList.add("is-bumping");
    }

    const solvedCount = state.solved.length;
    el.solvedValue.textContent = String(solvedCount);
    el.solvedCounter.textContent = `${solvedCount} / ${TOTAL_BOARD_IDIOMS}`;
    const percentage = (solvedCount / TOTAL_BOARD_IDIOMS) * 100;
    el.progressFill.style.width = `${percentage}%`;
    el.progressTrack.setAttribute("aria-valuenow", String(solvedCount));

    if (state.combo >= 2) {
      el.comboBadge.hidden = false;
      el.comboValue.textContent = `×${state.combo}`;
    } else {
      el.comboBadge.hidden = true;
    }

    el.hintCount.textContent = String(state.hints);
    el.hintBtn.disabled = state.hints <= 0 || state.gameOver;
    el.hintBtn.setAttribute(
      "aria-label",
      state.hints > 0 ? `提示，剩余 ${state.hints} 次` : "提示已用完"
    );
    el.clearBtn.disabled = state.selected.length === 0 || state.busy;
  }

  function renderSolvedGrid(highlightIndex = -1) {
    el.solvedGrid.innerHTML = "";
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < TOTAL_BOARD_IDIOMS; index += 1) {
      const idiom = state.solved[index];
      if (idiom) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `solved-card${index === highlightIndex ? " is-new" : ""}`;
        button.setAttribute(
          "aria-label",
          `第 ${index + 1} 则，查看成语「${idiom.word}」的释义与典故`
        );
        button.innerHTML =
          `<span class="solved-no">第 ${ORDINALS[index]} 则 · 已录</span>` +
          `<span class="solved-word">${escapeHtml(idiom.word)}</span>` +
          `<span class="solved-pinyin">${escapeHtml(idiom.pinyin)}</span>` +
          `<span class="solved-open" aria-hidden="true">读典故 ↗</span>`;
        button.addEventListener("click", () =>
          showIdiomDetail(idiom.index, { kind: "solved", solvedIndex: index }, button)
        );
        fragment.appendChild(button);
      } else {
        const slot = document.createElement("div");
        slot.className = "solved-slot";
        slot.dataset.number = ORDINALS[index];
        slot.innerHTML = `<span>第 ${ORDINALS[index]} 则 · 待消</span>`;
        fragment.appendChild(slot);
      }
    }

    el.solvedGrid.appendChild(fragment);
  }

  /* ---------- 投降与答案 ---------- */

  function renderAnswerSection() {
    el.answerGrid.innerHTML = "";
    const fragment = document.createDocumentFragment();

    state.idioms.forEach((idiom, index) => {
      const solved = state.solvedSet.has(index);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `answer-card${solved ? " is-solved" : " is-unsolved"}`;
      button.dataset.answerIndex = String(index);
      button.setAttribute(
        "aria-label",
        `查看成语「${idiom.word}」，${solved ? "已消除" : "未消除"}`
      );
      button.innerHTML =
        `<span class="answer-status">${solved ? "已消除" : "未消除"}</span>` +
        `<span class="answer-word">${escapeHtml(idiom.word)}</span>` +
        `<span class="answer-pinyin">${escapeHtml(idiom.pinyin)}</span>`;
      button.addEventListener("click", () =>
        showIdiomDetail(
          idiom.index,
          { kind: "answers", solved },
          button
        )
      );
      fragment.appendChild(button);
    });

    el.answerGrid.appendChild(fragment);
    el.answerCounter.textContent = `${state.solved.length} / ${TOTAL_BOARD_IDIOMS} 已消除`;
    el.answerSection.hidden = false;
  }

  function scrollToAnswers() {
    el.answerSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function surrenderGame() {
    if (!state.hasGame || state.gameOver) return;

    state.gameOver = true;
    syncTimer();
    state.elapsed = getElapsed();
    state.surrendered = true;
    state.busy = true;
    state.selected = [];
    updateTimerDisplay();
    hideHintStrip();

    state.tiles.forEach((tile) => {
      if (tile.solved || !tile.element) return;
      tile.element.classList.remove("is-selected", "is-wrong", "is-hint");
      tile.element.disabled = true;
      tile.element.setAttribute("aria-pressed", "false");
      tile.element.setAttribute(
        "aria-label",
        `未消除的汉字「${tile.char}」，本局已投降`
      );
    });

    updateSelectionStatus();
    updateHud(0);
    el.hintBtn.disabled = true;
    el.comboBadge.hidden = true;
    renderAnswerSection();
    const surrenderLabel = el.surrenderBtn.querySelector("span");
    if (surrenderLabel) surrenderLabel.textContent = "查看答案";
    el.surrenderBtn.classList.add("is-answer-link");
    el.surrenderBtn.setAttribute("aria-label", "查看本局答案");
    el.surrenderBtn.hidden = false;
    updateStartLabel();

    announce("本局已投降，十二则成语答案已展开。");
    showToast("已投降，答案已展开", "", 2600);
    window.setTimeout(scrollToAnswers, 80);
  }

  function openSurrenderConfirm() {
    const html = `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <div class="confirm-mark" aria-hidden="true">降</div>
      <h2 id="dialogTitle">要投降吗？</h2>
      <p>本局将立即结束，并展开全部十二则成语的答案。<br>已消除的成语会保留在记录中，本局不计入最高分。</p>
      <div class="confirm-actions">
        <button type="button" class="btn btn--ghost" data-action="close" data-autofocus>继续这一局</button>
        <button type="button" class="btn btn--primary" data-action="confirm-surrender">投降并看答案</button>
      </div>
    `;
    openDialog({ html, className: "dialog--confirm", type: "surrender" });
  }

  /* ---------- 提示 ---------- */

  async function useHint() {
    if (state.busy || state.gameOver) return;
    if (state.hints <= 0) {
      showToast("本局的提示已经用完了", "", 1800);
      return;
    }

    const unsolvedIndices = state.idioms
      .map((_, index) => index)
      .filter((index) => !state.solvedSet.has(index));
    if (unsolvedIndices.length === 0) return;

    if (!state.started) startClock();
    clearHintHighlight();

    const idiomIndex =
      unsolvedIndices[Math.floor(Math.random() * unsolvedIndices.length)];
    const idiom = state.idioms[idiomIndex];
    const candidateTiles = state.tiles.filter(
      (tile) => tile.idiomIndex === idiomIndex && !tile.solved
    );
    if (candidateTiles.length === 0) return;

    const unselected = candidateTiles.filter(
      (tile) => !state.selected.includes(state.tiles.indexOf(tile))
    );
    const pool = unselected.length > 0 ? unselected : candidateTiles;
    const tile = pool[Math.floor(Math.random() * pool.length)];

    state.hints -= 1;
    state.hintTileIndex = state.tiles.indexOf(tile);
    tile.element.classList.add("is-hint");

    window.clearTimeout(state.hintTimeout);
    state.hintTimeout = window.setTimeout(() => {
      tile.element.classList.remove("is-hint");
      state.hintTileIndex = -1;
    }, 5200);

    el.hintText.innerHTML =
      `<strong>${escapeHtml(tile.char)}</strong> 字 · 正在翻阅释义…`;
    el.hintStrip.hidden = false;
    window.clearTimeout(hintHideTimer);
    hintHideTimer = window.setTimeout(() => hideHintStrip(), 16000);

    updateHud(0);
    Sound.hint();

    const request = ++state.hintRequest;
    try {
      const detail = await loadDetail(idiom.index);
      if (request !== state.hintRequest || state.gameOver) return;
      el.hintText.innerHTML =
        `<strong>${escapeHtml(tile.char)}</strong> 字 · ${escapeHtml(
          truncate(detail.e, 64)
        )}`;
    } catch (error) {
      if (request !== state.hintRequest || state.gameOver) return;
      el.hintText.innerHTML =
        `<strong>${escapeHtml(tile.char)}</strong> 字 · 试着找出含有这个字的成语`;
    }

    announce(`提示：试试含「${tile.char}」字的成语。`);
  }

  function hideHintStrip() {
    el.hintStrip.hidden = true;
    el.hintText.textContent = "";
    window.clearTimeout(hintHideTimer);
    clearHintHighlight();
  }

  function clearHintHighlight() {
    window.clearTimeout(state.hintTimeout);
    state.hintTimeout = null;
    if (state.hintTileIndex >= 0) {
      state.tiles[state.hintTileIndex]?.element?.classList.remove("is-hint");
      state.hintTileIndex = -1;
    }
  }

  /* ---------- 结束与庆祝 ---------- */

  function finishGame() {
    if (state.surrendered) return;
    state.gameOver = true;
    syncTimer();
    state.elapsed = getElapsed();
    updateTimerDisplay();
    updateHud(0);
    el.hintBtn.disabled = true;
    el.surrenderBtn.hidden = true;
    el.comboBadge.hidden = true;

    const storedBest = Math.max(
      state.bestScore,
      Number(readStorage(STORAGE_KEYS.best, 0)) || 0
    );
    const isNewBest = state.score > storedBest;
    const bestScore = Math.max(storedBest, state.score);
    state.bestScore = bestScore;
    if (isNewBest) writeStorage(STORAGE_KEYS.best, state.score);
    updateBestScoreUI();
    const accuracy =
      state.attempts > 0
        ? Math.round((TOTAL_BOARD_IDIOMS / state.attempts) * 100)
        : 100;

    updateStartLabel();

    window.setTimeout(() => {
      if (overlayState.open) {
        closeOverlay({ restoreFocus: false, immediate: true });
      }
      launchConfetti();
      Sound.win();
      openWinDialog({ isNewBest, bestScore, accuracy });
    }, 430);
  }

  function openWinDialog({ isNewBest, bestScore, accuracy }) {
    const difficulty = difficultyAt(state.gameDifficulty);
    const html = `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <div class="win-inner">
        <div class="win-seal" aria-hidden="true">妙</div>
        <p class="win-eyebrow">十二则成语 · 全部归位</p>
        <h2 class="win-title" id="dialogTitle">大功告成</h2>
        <p class="win-copy">难度 ${difficulty.name} ×${formatMultiplier(difficulty.multiplier)} · 最高连击 ×${state.maxCombo} · 错误 ${state.errors} 次</p>
        <div class="win-stats">
          <div class="win-stat"><span>得分</span><strong>${escapeHtml(String(state.score))}</strong></div>
          <div class="win-stat"><span>用时</span><strong>${escapeHtml(formatTime(state.elapsed))}</strong></div>
          <div class="win-stat"><span>准确率</span><strong>${accuracy}%</strong></div>
        </div>
        <p class="win-best">${
          isNewBest ? "新纪录 · 此局已写入你的最高分" : `历史最高分 · ${bestScore}`
        }</p>
        <div class="win-actions">
          <button type="button" class="btn btn--primary" data-action="play-again">
            ${ICON_REPLAY}<span>再来一局</span>
          </button>
          <button type="button" class="btn btn--ghost" data-action="review">回顾成语</button>
          <button type="button" class="btn btn--ghost" data-action="home">${ICON_HOME}<span>返回首页</span></button>
        </div>
      </div>
    `;

    openDialog({ html, className: "dialog--win", type: "win" });
  }

  function launchConfetti() {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#b23b28", "#d3b276", "#4d675c", "#f7eedc", "#8d2a1c"];

    for (let index = 0; index < 44; index += 1) {
      const piece = document.createElement("span");
      piece.className = `confetti${index % 4 === 0 ? " confetti--round" : ""}`;
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.background = colors[index % colors.length];
      piece.style.setProperty("--fall", `${2.8 + Math.random() * 1.9}s`);
      piece.style.setProperty("--delay", `${Math.random() * 0.55}s`);
      piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 260}px`);
      piece.style.setProperty("--spin", `${360 + Math.random() * 900}deg`);
      piece.style.opacity = "0";
      document.body.appendChild(piece);
      window.setTimeout(() => piece.remove(), 5400);
    }
  }

  function spawnParticles(tileElement) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const rect = tileElement.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    for (let index = 0; index < 7; index += 1) {
      const particle = document.createElement("span");
      particle.className = "particle";
      particle.style.left = `${centerX}px`;
      particle.style.top = `${centerY}px`;
      particle.style.setProperty("--dx", `${(Math.random() - 0.5) * 110}px`);
      particle.style.setProperty("--dy", `${-20 - Math.random() * 90}px`);
      particle.style.setProperty("--rot", `${Math.random() * 300 - 150}deg`);
      particle.style.animationDelay = `${Math.random() * 90}ms`;
      document.body.appendChild(particle);
      window.setTimeout(() => particle.remove(), 900);
    }
  }

  function spawnScoreFloat(selectedTiles, gained, speedPoints, seconds) {
    const rects = selectedTiles
      .map((tile) => tile.element.getBoundingClientRect())
      .filter(Boolean);
    if (rects.length === 0) return;

    const centerX =
      rects.reduce((sum, rect) => sum + rect.left + rect.width / 2, 0) /
      rects.length;
    const centerY =
      rects.reduce((sum, rect) => sum + rect.top + rect.height / 2, 0) /
      rects.length;

    const float = document.createElement("span");
    float.className = "score-float";
    float.innerHTML =
      `+${gained}` +
      `<small>用时 ${seconds.toFixed(1)} 秒 · 速度奖励 +${speedPoints}</small>`;
    float.style.left = `${centerX}px`;
    float.style.top = `${centerY}px`;
    document.body.appendChild(float);
    window.setTimeout(() => float.remove(), 1000);
  }

  /* ---------- 详情按需加载 ---------- */

  function loadDetail(index) {
    const chunk = Math.floor(index / DETAIL_CHUNK_SIZE);
    const localIndex = index % DETAIL_CHUNK_SIZE;

    if (detailCache.has(chunk)) {
      return Promise.resolve(detailCache.get(chunk)[localIndex]);
    }

    if (detailPromises.has(chunk)) {
      return detailPromises.get(chunk).then((details) => details[localIndex]);
    }

    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `details/detail-${String(chunk).padStart(3, "0")}.js`;
      script.async = true;
      script.charset = "utf-8";
      script.onload = () => {
        const details = window.IDIOM_DETAIL_CHUNKS?.[chunk];
        if (!Array.isArray(details)) {
          detailPromises.delete(chunk);
          reject(new Error("详情数据格式不正确"));
          return;
        }
        detailCache.set(chunk, details);
        resolve(details);
      };
      script.onerror = () => {
        detailPromises.delete(chunk);
        reject(new Error("详情数据加载失败"));
      };
      document.head.appendChild(script);
    });

    detailPromises.set(chunk, promise);
    promise.catch(() => detailPromises.delete(chunk));
    return promise.then((details) => details[localIndex]);
  }

  /* ---------- 详情弹窗 ---------- */

  function quoteBlock(value) {
    if (!Array.isArray(value)) return "";
    const text = value[0] ? `<p>${formatText(value[0])}</p>` : "";
    const book = value[1]
      ? `<span class="quote-source">—— ${escapeHtml(value[1])}</span>`
      : "";
    if (!text && !book) return "";
    return `<div class="quote-block">${text}${book}</div>`;
  }

  function renderIdiomDetail(idiom, detail, context) {
    const sections = [];

    sections.push(`
      <section class="info-section info-section--explanation">
        <h3>释义</h3>
        <p>${formatText(detail.e || "释义暂缺。")}</p>
      </section>
    `);

    if (detail.s) {
      sections.push(`<section class="info-section"><h3>出处</h3>${quoteBlock(detail.s)}</section>`);
    }
    if (detail.q) {
      sections.push(`<section class="info-section"><h3>引用</h3>${quoteBlock(detail.q)}</section>`);
    }
    if (detail.x) {
      sections.push(`<section class="info-section"><h3>例句</h3>${quoteBlock(detail.x)}</section>`);
    }
    if (Array.isArray(detail.t) && detail.t.length > 0) {
      sections.push(`
        <section class="info-section">
          <h3>典故</h3>
          <div class="story-text">
            ${detail.t.map((paragraph) => `<p>${formatText(paragraph)}</p>`).join("")}
          </div>
        </section>
      `);
    }
    if (detail.u) {
      sections.push(`<section class="info-section"><h3>用法</h3><p>${formatText(detail.u)}</p></section>`);
    }
    if (detail.n) {
      sections.push(`<section class="info-section"><h3>辨析</h3><p>${formatText(detail.n)}</p></section>`);
    }

    if (Array.isArray(detail.p) && (detail.p[0] || detail.p[1])) {
      sections.push(`
        <section class="info-section">
          <h3>易错</h3>
          <div class="spelling-grid">
            <div class="spelling-cell spelling-cell--right">
              <span>正确</span><strong>${escapeHtml(detail.p[0] || "—")}</strong>
            </div>
            <div class="spelling-cell spelling-cell--wrong">
              <span>误写</span><strong>${escapeHtml(detail.p[1] || "—")}</strong>
            </div>
          </div>
          ${detail.p[2] ? `<p style="margin-top:8px;font-size:12px;color:var(--ink-faint)">${formatText(detail.p[2])}</p>` : ""}
        </section>
      `);
    }

    const similar = Array.isArray(detail.m) ? detail.m : [];
    const opposite = Array.isArray(detail.o) ? detail.o : [];
    if (similar.length > 0 || opposite.length > 0) {
      sections.push(`
        <section class="info-section">
          <h3>近义与反义</h3>
          ${
            similar.length > 0
              ? `<div class="tag-row">${similar
                  .map((word) => `<span class="info-tag info-tag--similar">近 · ${escapeHtml(word)}</span>`)
                  .join("")}</div>`
              : ""
          }
          ${
            opposite.length > 0
              ? `<div class="tag-row" style="margin-top:7px">${opposite
                  .map((word) => `<span class="info-tag info-tag--opposite">反 · ${escapeHtml(word)}</span>`)
                  .join("")}</div>`
              : ""
          }
        </section>
      `);
    }

    const wordCharacters = Array.from(idiom.word)
      .map(
        (character, characterIndex) =>
          `<span style="animation-delay:${characterIndex * 55}ms">${escapeHtml(character)}</span>`
      )
      .join("");

    const isSolved = context?.kind === "solved";
    const isAnswer = context?.kind === "answers";
    const solvedIndex = isSolved ? context.solvedIndex : -1;
    const position = isSolved
      ? `已消除 · 第 ${ORDINALS[solvedIndex]} 则`
      : isAnswer
        ? `本局答案 · ${context.solved ? "已消除" : "未消除"}`
        : "成语记录";
    const footerPosition = isSolved
      ? `第 ${solvedIndex + 1} 则 · 共 ${state.solved.length} 则`
      : isAnswer
        ? `本局答案 · 共 ${TOTAL_BOARD_IDIOMS} 则`
        : `已收录 · 共 ${records.size} 则`;
    const footer = isSolved
      ? `
        <div class="modal-nav">
          <button type="button" data-action="prev-idiom" ${solvedIndex === 0 ? "disabled" : ""} aria-label="上一则成语">
            ${ICON_LEFT}<span>上一则</span>
          </button>
          <button type="button" data-action="next-idiom" ${solvedIndex === state.solved.length - 1 ? "disabled" : ""} aria-label="下一则成语">
            <span>下一则</span>${ICON_RIGHT}
          </button>
        </div>
      `
      : isAnswer
        ? `
          <button type="button" class="btn btn--ghost" data-action="back-answers" style="min-height:32px;padding:0 15px;font-size:10px">
            返回答案
          </button>
        `
        : `
          <button type="button" class="btn btn--ghost" data-action="back-records" style="min-height:32px;padding:0 15px;font-size:10px">
            返回记录
          </button>
        `;

    return `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <header class="idiom-head">
        <p class="idiom-head-kicker">${position}</p>
        <h2 class="idiom-word" id="dialogTitle">${wordCharacters}</h2>
        <p class="idiom-pinyin">${escapeHtml(idiom.pinyin)}</p>
        ${detail.a ? `<p class="idiom-meta">${escapeHtml(detail.a)}</p>` : ""}
      </header>
      <div class="idiom-body">${sections.join("")}</div>
      <footer class="idiom-footer">
        <span class="idiom-position">${footerPosition}</span>
        ${footer}
      </footer>
    `;
  }

  function loadingDetailHtml() {
    return `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <h2 class="sr-only" id="dialogTitle">成语详情</h2>
      <div class="detail-loading">
        <span class="loading-seal" aria-hidden="true">阅</span>
        <p>正在翻开这则成语…</p>
      </div>
    `;
  }

  function errorDetailHtml(index) {
    return `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <h2 class="sr-only" id="dialogTitle">资料读取失败</h2>
      <div class="detail-error">
        <p>这则成语的资料暂时没有翻开。</p>
        <button type="button" class="btn btn--primary" data-action="retry-detail" data-index="${index}">再试一次</button>
      </div>
    `;
  }

  async function showIdiomDetail(index, context, trigger = null) {
    const idiom = makeIdiom(index);
    const request = ++state.detailRequest;
    const wasOpen = overlayState.open;

    if (!wasOpen) {
      openDialog({
        html: loadingDetailHtml(),
        className: "dialog--idiom",
        type: "idiom",
        trigger,
      });
    } else {
      overlayState.type = "idiom";
      setDialogContent(loadingDetailHtml(), "dialog--idiom");
      el.dialog.scrollTop = 0;
    }

    overlayState.detailContext = context;
    if (trigger && !wasOpen) overlayState.lastFocus = trigger;

    try {
      const detail = await loadDetail(index);
      if (request !== state.detailRequest || !overlayState.open || overlayState.type !== "idiom") {
        return;
      }
      setDialogContent(renderIdiomDetail(idiom, detail, context), "dialog--idiom");
      el.dialog.scrollTop = 0;
      el.dialog.querySelector(".dialog-close")?.focus({ preventScroll: true });
    } catch (error) {
      if (request !== state.detailRequest || !overlayState.open || overlayState.type !== "idiom") {
        return;
      }
      setDialogContent(errorDetailHtml(index), "dialog--idiom");
      el.dialog.scrollTop = 0;
      el.dialog.querySelector(".dialog-close")?.focus({ preventScroll: true });
    }
  }

  function navigateSolved(direction) {
    const context = overlayState.detailContext;
    if (!context || context.kind !== "solved") return;
    const nextIndex = context.solvedIndex + direction;
    if (nextIndex < 0 || nextIndex >= state.solved.length) return;
    showIdiomDetail(
      state.solved[nextIndex].index,
      { kind: "solved", solvedIndex: nextIndex }
    );
  }

  /* ---------- 成语记录 ---------- */

  function recordItems(query) {
    const normalizedQuery = normalizeSearch(query);
    const items = [];

    records.forEach((record, word) => {
      const index = WORD_INDEX.get(word);
      if (index === undefined) return;
      const pinyin = PINYIN[index] || "";
      if (normalizedQuery) {
        const wordMatch = normalizeSearch(word).includes(normalizedQuery);
        const pinyinMatch = normalizeSearch(pinyin).includes(normalizedQuery);
        if (!wordMatch && !pinyinMatch) return;
      }
      items.push({ index, word, pinyin, ...record });
    });

    items.sort((left, right) => right.last - left.last || right.count - left.count);
    return items;
  }

  function recordsSummary() {
    if (records.size === 0) return "尚未收录";
    return `已收录 ${formatNumber(records.size)} 则 · 共消除 ${formatNumber(recordsTotal)} 次`;
  }

  function recordsShellHtml() {
    return `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <header class="records-head">
        <span class="records-seal" aria-hidden="true">录</span>
        <h2 id="dialogTitle">成语记录</h2>
        <p>${escapeHtml(recordsSummary())}</p>
      </header>
      <div class="records-toolbar">
        <label class="records-search-wrap">
          ${ICON_SEARCH}
          <input class="records-search" id="recordsSearch" type="search" autocomplete="off" spellcheck="false" placeholder="搜索成语或拼音" value="${escapeHtml(state.recordsSearch)}" aria-label="搜索成语或拼音">
        </label>
        <span class="records-count" id="recordsCount"></span>
      </div>
      <div class="records-list" id="recordsList"></div>
      <div class="records-more-wrap" id="recordsMoreWrap" hidden>
        <button type="button" class="records-more" data-action="records-more">加载更多</button>
      </div>
      <p class="records-footnote">记录保存在本机浏览器中 · 点击成语可查看释义与典故</p>
    `;
  }

  function renderRecordsList() {
    const list = document.getElementById("recordsList");
    if (!list) return;

    const all = recordItems(state.recordsSearch);
    const visible = all.slice(0, state.recordsLimit);
    const count = document.getElementById("recordsCount");
    const moreWrap = document.getElementById("recordsMoreWrap");

    if (count) {
      count.textContent = state.recordsSearch
        ? `找到 ${formatNumber(all.length)} 则`
        : "按最近收录";
    }

    list.innerHTML = visible
      .map((item) => {
        const date = formatRecordDate(item.last);
        return `
          <button type="button" class="record-card" data-action="open-record" data-index="${item.index}"
            aria-label="查看成语「${escapeHtml(item.word)}」，已收录 ${item.count} 次"
            title="${date ? `最近收录：${escapeHtml(date)}` : ""}">
            <span class="record-word">${escapeHtml(item.word)}</span>
            <span class="record-pinyin">${escapeHtml(item.pinyin)}</span>
            <span class="record-count">×${item.count}</span>
          </button>
        `;
      })
      .join("");

    if (all.length === 0) {
      if (moreWrap) moreWrap.hidden = true;
      list.innerHTML = `
        <div class="records-empty">
          <span class="empty-seal" aria-hidden="true">空</span>
          <p>${records.size === 0 ? "还没有收录成语" : "没有找到匹配的成语"}</p>
          <small>${records.size === 0 ? "先去消一局，消去的成语会收进这里" : "换个关键词试试"}</small>
        </div>
      `;
    } else if (moreWrap) {
      moreWrap.hidden = visible.length >= all.length;
    }
  }

  function openRecordsDialog(resetSearch = true) {
    if (resetSearch) {
      state.recordsSearch = "";
      state.recordsLimit = 80;
    }

    openDialog({
      html: recordsShellHtml(),
      className: "dialog--records",
      type: "records",
      focusSelector: "#recordsSearch",
    });
    renderRecordsList();
  }

  /* ---------- 弹窗系统 ---------- */

  function openDialog({ html, className = "", type = "", focusSelector = "", trigger = null }) {
    const wasOpen = overlayState.open;
    if (!wasOpen) {
      overlayState.lastFocus = trigger || document.activeElement;
      overlayState.token += 1;
    }

    overlayState.open = true;
    overlayState.type = type;

    el.dialog.className = `dialog ${className}`.trim();
    el.dialog.innerHTML = html;
    el.overlay.hidden = false;
    document.body.classList.add("modal-open");
    syncTimer();

    if (!wasOpen) {
      window.requestAnimationFrame(() => {
        el.overlay.classList.add("is-open");
      });
    }

    window.requestAnimationFrame(() => {
      const target = focusSelector
        ? el.dialog.querySelector(focusSelector)
        : el.dialog.querySelector("[data-autofocus]") ||
          el.dialog.querySelector(".dialog-close") ||
          el.dialog.querySelector("button");
      target?.focus({ preventScroll: true });
    });
  }

  function setDialogContent(html, className = "") {
    el.dialog.className = `dialog ${className}`.trim();
    el.dialog.innerHTML = html;
  }

  function closeOverlay(options = {}) {
    const { restoreFocus = true, immediate = false } = options;
    if (!overlayState.open) {
      if (immediate) {
        el.overlay.hidden = true;
        el.overlay.classList.remove("is-open");
        document.body.classList.remove("modal-open");
      }
      return;
    }

    const lastFocus = overlayState.lastFocus;
    const onClose = overlayState.onClose;
    const token = ++overlayState.token;

    overlayState.open = false;
    overlayState.type = "";
    overlayState.onClose = null;
    overlayState.detailContext = null;
    state.detailRequest += 1;

    el.overlay.classList.remove("is-open");
    document.body.classList.remove("modal-open");

    const finish = () => {
      if (token !== overlayState.token || overlayState.open) return;
      el.overlay.hidden = true;
      el.dialog.innerHTML = "";
      el.dialog.className = "dialog";
      if (restoreFocus && lastFocus?.isConnected) {
        lastFocus.focus({ preventScroll: true });
      }
      onClose?.();
      syncTimer();
    };

    if (immediate) finish();
    else window.setTimeout(finish, 310);
  }

  /* ---------- 玩法 / 重开确认 ---------- */

  function openHelpDialog() {
    const html = `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <header class="help-head">
        <span class="help-seal" aria-hidden="true">趣</span>
        <h2 id="dialogTitle">玩法</h2>
        <p>四字成趣 · 以文会友</p>
      </header>
      <div class="help-steps">
        <div class="help-step">
          <span class="help-step-no">一</span>
          <div>
            <h3>点选四字</h3>
            <p>棋盘上有六行八列、共四十八个汉字。依次点选四个字，顺序不限；再点一次可以取消。</p>
          </div>
        </div>
        <div class="help-step">
          <span class="help-step-no">二</span>
          <div>
            <h3>拼成成语</h3>
            <p>若这四个字恰好能组成一则成语，它们会化为金屑消散，成语收入下方的「已消除」。</p>
          </div>
        </div>
        <div class="help-step">
          <span class="help-step-no">三</span>
          <div>
            <h3>翻开典故</h3>
            <p>点击已消除的成语，可以查看拼音、释义、出处、例句、典故与近反义词。</p>
          </div>
        </div>
        <div class="help-step">
          <span class="help-step-no">四</span>
          <div>
            <h3>连击与提示</h3>
            <p>每次消除的间隔越短，速度奖励越高；连续消对也会累积连击。每局有三次提示：点亮一个汉字，并给出对应成语的释义线索。如果仍然没有头绪，可以点击提示旁的「投降」，查看全部十二则答案；投降后本局不计入最高分。</p>
          </div>
        </div>
        <div class="help-step">
          <span class="help-step-no">五</span>
          <div>
            <h3>难度与倍率</h3>
            <p>首页滑块可以选择五档难度。难度越高，棋盘越容易出现生僻成语，得分倍率也从 ×0.8 提高到 ×2.0。本局开始后难度锁定，完成本局后可以重新选择。</p>
          </div>
        </div>
        <div class="help-step">
          <span class="help-step-no">六</span>
          <div>
            <h3>收录记录</h3>
            <p>消去的成语会自动收进「成语记录」。首页或页首的记录入口，可以随时翻看以往收集的成语。</p>
          </div>
        </div>
      </div>
      <p class="help-note">词库收录全部 ${formatNumber(TOTAL_IDIOMS)} 则四字成语，按公开新闻语料中的词频加权抽取；长尾成语也保留最低权重。最近 30 局内出现过的成语不会重复出现。</p>
      <div class="help-actions">
        <button type="button" class="btn btn--primary" data-action="close" data-autofocus>知道了</button>
      </div>
    `;

    openDialog({ html, className: "dialog--help", type: "help" });
  }

  function openRestartConfirm() {
    const html = `
      <button type="button" class="dialog-close" data-action="close" aria-label="关闭">${ICON_X}</button>
      <div class="confirm-mark" aria-hidden="true">换</div>
      <h2 id="dialogTitle">换一局？</h2>
      <p>当前这一局的进度与得分将会清空，<br>十二则成语会重新排布。</p>
      <div class="confirm-actions">
        <button type="button" class="btn btn--ghost" data-action="close" data-autofocus>继续这一局</button>
        <button type="button" class="btn btn--primary" data-action="confirm-restart">重新开局</button>
      </div>
    `;
    openDialog({ html, className: "dialog--confirm", type: "confirm" });
  }

  /* ---------- 弹窗事件 ---------- */

  el.dialog.addEventListener("click", (event) => {
    const actionTarget = event.target.closest("[data-action]");
    if (!actionTarget) return;
    const action = actionTarget.dataset.action;

    switch (action) {
      case "close":
        closeOverlay();
        break;
      case "prev-idiom":
        navigateSolved(-1);
        break;
      case "next-idiom":
        navigateSolved(1);
        break;
      case "play-again":
        closeOverlay({ restoreFocus: false, immediate: true });
        startGame();
        break;
      case "review":
        closeOverlay({ restoreFocus: false, immediate: true });
        document
          .querySelector(".solved-section")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
      case "home":
        closeOverlay({ restoreFocus: false, immediate: true });
        showHome();
        break;
      case "confirm-restart":
        closeOverlay({ restoreFocus: false, immediate: true });
        startGame();
        break;
      case "confirm-surrender":
        closeOverlay({ restoreFocus: false, immediate: true });
        surrenderGame();
        break;
      case "back-answers":
        closeOverlay({ restoreFocus: false });
        window.setTimeout(scrollToAnswers, 340);
        break;
      case "back-records":
        openRecordsDialog(false);
        break;
      case "open-record": {
        const index = Number(actionTarget.dataset.index);
        if (Number.isInteger(index)) {
          showIdiomDetail(index, { kind: "records" });
        }
        break;
      }
      case "records-more":
        state.recordsLimit += 80;
        renderRecordsList();
        break;
      case "retry-detail": {
        const index = Number(actionTarget.dataset.index);
        if (Number.isInteger(index)) {
          showIdiomDetail(index, overlayState.detailContext || { kind: "records" });
        }
        break;
      }
      default:
        break;
    }
  });

  el.dialog.addEventListener("input", (event) => {
    if (event.target.id !== "recordsSearch") return;
    state.recordsSearch = event.target.value;
    state.recordsLimit = 80;
    renderRecordsList();
  });

  el.backdrop.addEventListener("click", () => closeOverlay());

  document.addEventListener("keydown", (event) => {
    if (!overlayState.open) {
      if (event.key === "Escape" && state.view === "game" && state.selected.length > 0 && !state.busy) {
        event.preventDefault();
        clearSelection();
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeOverlay();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = Array.from(
      el.dialog.querySelectorAll(
        'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => element.offsetParent !== null);

    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  /* ---------- 首页与页头操作 ---------- */

  el.startBtn.addEventListener("click", handleStart);
  el.brandLink.addEventListener("click", (event) => {
    event.preventDefault();
    showHome();
  });
  el.homeBtn.addEventListener("click", showHome);
  el.helpBtn.addEventListener("click", openHelpDialog);
  el.footerHelpBtn.addEventListener("click", openHelpDialog);
  el.recordsBtn.addEventListener("click", () => openRecordsDialog(true));
  el.homeRecordsBtn.addEventListener("click", () => openRecordsDialog(true));
  el.footerRecordsBtn.addEventListener("click", () => openRecordsDialog(true));

  el.difficultyRange.addEventListener("input", () => {
    if (state.hasGame && !state.gameOver) return;
    const level = Number(el.difficultyRange.value);
    if (!Number.isInteger(level) || level < 1 || level > DIFFICULTIES.length) return;
    state.selectedDifficulty = level;
    writeStorage(STORAGE_KEYS.difficulty, String(level));
    updateDifficultyUI();
  });

  el.restartBtn.addEventListener("click", () => {
    if (state.started && !state.gameOver) {
      openRestartConfirm();
    } else {
      startGame();
    }
  });

  el.hintBtn.addEventListener("click", useHint);
  el.hintClose.addEventListener("click", hideHintStrip);
  el.clearBtn.addEventListener("click", clearSelection);

  el.surrenderBtn.addEventListener("click", () => {
    if (state.surrendered) {
      scrollToAnswers();
      return;
    }
    if (!state.hasGame || state.gameOver) return;
    openSurrenderConfirm();
  });

  el.soundBtn.addEventListener("click", () => {
    state.soundOn = !state.soundOn;
    writeStorage(STORAGE_KEYS.sound, state.soundOn ? "1" : "0");
    updateSoundButton();
    if (state.soundOn) {
      Sound.ensure();
      Sound.select(0);
      showToast("音效已开启", "", 1300);
    } else {
      showToast("音效已关闭", "", 1300);
    }
  });

  function updateSoundButton() {
    el.soundBtn.setAttribute("aria-pressed", state.soundOn ? "true" : "false");
    el.soundBtn.setAttribute("aria-label", state.soundOn ? "关闭音效" : "开启音效");
  }

  /* ---------- 棋盘键盘移动 ---------- */

  el.board.addEventListener("keydown", (event) => {
    const key = event.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) {
      return;
    }
    const currentButton = event.target.closest(".tile");
    if (!currentButton) return;
    const currentIndex = Number(currentButton.dataset.index);
    if (!Number.isInteger(currentIndex)) return;

    let nextIndex = currentIndex;
    if (key === "ArrowLeft") nextIndex -= 1;
    if (key === "ArrowRight") nextIndex += 1;
    if (key === "ArrowUp") nextIndex -= ROW_SIZE;
    if (key === "ArrowDown") nextIndex += ROW_SIZE;
    if (key === "Home") nextIndex = 0;
    if (key === "End") nextIndex = state.tiles.length - 1;

    if (key === "ArrowLeft" && currentIndex % ROW_SIZE === 0) return;
    if (key === "ArrowRight" && currentIndex % ROW_SIZE === ROW_SIZE - 1) return;
    if (nextIndex < 0 || nextIndex >= state.tiles.length) return;

    let target = state.tiles[nextIndex]?.element;
    let guard = 0;
    while (target?.disabled && guard < state.tiles.length) {
      nextIndex += ["ArrowLeft", "ArrowUp"].includes(key) ? -1 : 1;
      if (nextIndex < 0 || nextIndex >= state.tiles.length) break;
      target = state.tiles[nextIndex]?.element;
      guard += 1;
    }

    if (target && !target.disabled) {
      event.preventDefault();
      target.focus({ preventScroll: false });
    }
  });

  /* ---------- 页面可见性、记录保存与初始化 ---------- */

  document.addEventListener("visibilitychange", syncTimer);
  window.addEventListener("pageshow", syncTimer);

  window.addEventListener("pagehide", () => {
    if (state.timerRunning) {
      state.elapsed += performance.now() - state.timerStart;
      state.timerRunning = false;
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
    saveRecords();
  });

  function init() {
    const savedSound = readStorage(STORAGE_KEYS.sound, "1");
    state.soundOn = savedSound !== "0";
    updateSoundButton();

    records = loadRecords();
    recordsTotal = 0;
    records.forEach((record) => {
      recordsTotal += record.count;
    });

    state.recentGames = loadRecentGames();
    rebuildRecentWords();
    state.selectedDifficulty = loadDifficulty();
    state.gameDifficulty = state.selectedDifficulty;
    state.bestScore = Math.max(0, Number(readStorage(STORAGE_KEYS.best, 0)) || 0);

    el.homeIdiomCount.textContent = formatNumber(TOTAL_IDIOMS);
    el.homeIdiomStat.textContent = formatNumber(TOTAL_IDIOMS);
    updateRecordCounts();
    updateStartLabel();
    updateView();

    if (new URLSearchParams(window.location.search).has("debug")) {
      window.__IDIOM_DEBUG__ = {
        getGame: () => ({
          view: state.view,
          hasGame: state.hasGame,
          gameOver: state.gameOver,
          idioms: state.idioms.map((idiom) => ({
            index: idiom.index,
            word: idiom.word,
            pinyin: idiom.pinyin,
            key: idiom.key,
          })),
          solved: state.solved.map((idiom) => idiom.word),
          selected: state.selected.length,
          hints: state.hints,
          score: state.score,
          combo: state.combo,
          started: state.started,
          records: records.size,
          recordsTotal,
          recentGames: state.recentGames.length,
          recentWords: state.recentWords.size,
          difficulty: state.selectedDifficulty,
          gameDifficulty: state.gameDifficulty,
          multiplier: difficultyAt(state.gameDifficulty).multiplier,
          surrendered: state.surrendered,
          bestScore: state.bestScore,
          lastIntervalMs: state.lastIntervalMs,
          lastSpeedBonus: state.lastSpeedBonus,
          lastSpeedPoints: state.lastSpeedPoints,
        }),
        getRecent: () => state.recentGames.map((group) => group.slice()),
        newGame: () => startGame(),
        getDb: () => {
          let minWeight = Infinity;
          let maxWeight = 0;
          for (const weight of WEIGHTS) {
            if (weight < minWeight) minWeight = weight;
            if (weight > maxWeight) maxWeight = weight;
          }
          return { count: TOTAL_IDIOMS, minWeight, maxWeight };
        },
      };
    }
  }

  init();
})();
