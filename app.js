// === 常量与存储键 ===
const STORAGE_KEY = 'pomodoro_tasks';
const ACTIVE_TASK_KEY = 'pomodoro_active_task_id';
const THEME_KEY = 'pomodoro_theme';

// === DOM 元素 ===
const timerEl = document.getElementById('timer');
const focusStatusEl = document.getElementById('focusStatus');
const toggleBtn = document.getElementById('toggleBtn');
const resetBtn = document.getElementById('resetBtn');
const toastEl = document.getElementById('toast');
const themeToggleBtn = document.getElementById('themeToggle');
const durationBtns = document.querySelectorAll('.duration-btn'); // 临时测试选项

const todoForm = document.getElementById('todoForm');
const todoInput = document.getElementById('todoInput');
const todoList = document.getElementById('todoList');
const todoEmpty = document.getElementById('todoEmpty');

// === 状态 ===
let currentDuration = 25 * 60;
let remainingMs = currentDuration * 1000;
let endTime = null;
let timerId = null;
let toastTimerId = null;
let audioCtx = null;

let tasks = loadTasks();
let activeTaskId = loadActiveTaskId();
let currentTheme = loadTheme();

// === 深色模式切换与持久化 ===
function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // 忽略存储受限时的异常
  }

  try {
    if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // 忽略 matchMedia 异常
  }
  return 'light';
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // 忽略存储受限时的异常
  }
}

function applyTheme(theme) {
  currentTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', currentTheme);

  if (themeToggleBtn) {
    const isDark = currentTheme === 'dark';
    themeToggleBtn.textContent = isDark ? '☀️ 浅色模式' : '🌙 深色模式';
    themeToggleBtn.setAttribute('aria-pressed', String(isDark));
  }
}

if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    saveTheme(nextTheme);
  });
}

// === 提示音（Web Audio API） ===
function ensureAudioContext() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function scheduleChime(ctx) {
  const now = ctx.currentTime;
  const notes = [880, 1174.66]; // 清脆的双音提示（A5 -> D6）

  notes.forEach((freq, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const startTime = now + index * 0.16;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.22, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + 0.3);
  });
}

function playFinishSound() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx
        .resume()
        .then(() => scheduleChime(ctx))
        .catch(() => {});
    } else {
      scheduleChime(ctx);
    }
  } catch {
    // 忽略浏览器音频受限时的异常
  }
}

// === 轻量提示 ===
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');

  if (toastTimerId !== null) {
    clearTimeout(toastTimerId);
  }
  toastTimerId = setTimeout(() => {
    toastEl.classList.remove('show');
    toastTimerId = null;
  }, 3500);
}

// === 存储读写与兜底 ===
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (item) =>
          item !== null &&
          typeof item === 'object' &&
          (Number.isFinite(item.id) ||
            (typeof item.id === 'string' && item.id.length > 0)) &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      )
      .map((item) => ({
        id: item.id,
        text: item.text.trim(),
        completed: Boolean(item.completed),
        pomodoros:
          Number.isInteger(item.pomodoros) && item.pomodoros >= 0
            ? item.pomodoros
            : 0,
      }));
  } catch {
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // 忽略存储受限时的异常
  }
}

function loadActiveTaskId() {
  try {
    const raw = localStorage.getItem(ACTIVE_TASK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const exists = tasks.some((task) => task.id === parsed);
    return exists ? parsed : null;
  } catch {
    return null;
  }
}

function saveActiveTaskId() {
  try {
    if (activeTaskId === null) {
      localStorage.removeItem(ACTIVE_TASK_KEY);
    } else {
      localStorage.setItem(ACTIVE_TASK_KEY, JSON.stringify(activeTaskId));
    }
  } catch {
    // 忽略存储受限时的异常
  }
}

// === 番茄钟逻辑 ===
function updateDisplay() {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  timerEl.textContent = `${minutes}:${seconds}`;
}

function updateFocusStatus() {
  const activeTask = tasks.find((task) => task.id === activeTaskId);
  if (activeTask) {
    focusStatusEl.textContent = `当前正在专注：${activeTask.text}`;
    focusStatusEl.classList.add('has-focus');
  } else {
    focusStatusEl.textContent = '未选择专注任务（点击下方任务即可专注）';
    focusStatusEl.classList.remove('has-focus');
  }
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  endTime = null;
  toggleBtn.textContent = '开始';
}

function handleTimerComplete() {
  remainingMs = 0;
  updateDisplay();
  stopTimer();
  playFinishSound();

  const activeTask = tasks.find((task) => task.id === activeTaskId);
  if (activeTask) {
    activeTask.pomodoros += 1;
    saveTasks();
    renderTasks();
    showToast(`专注完成！「${activeTask.text}」番茄数 +1（共 🍅 x${activeTask.pomodoros}）`);
  } else {
    showToast('专注时间到！休息一下吧 🍅');
  }
}

function syncCountdown() {
  if (timerId === null || endTime === null) return;

  remainingMs = Math.max(0, endTime - Date.now());
  updateDisplay();

  if (remainingMs <= 0) {
    handleTimerComplete();
  }
}

toggleBtn.addEventListener('click', () => {
  if (timerId !== null) {
    remainingMs = Math.max(0, endTime - Date.now());
    updateDisplay();
    stopTimer();
    return;
  }

  // 在用户点击时预先激活 AudioContext，避免归零时被浏览器静音策略拦截
  ensureAudioContext();

  if (remainingMs <= 0) {
    remainingMs = currentDuration * 1000;
    updateDisplay();
  }

  endTime = Date.now() + remainingMs;
  toggleBtn.textContent = '暂停';
  timerId = setInterval(syncCountdown, 250);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    syncCountdown();
  }
});

resetBtn.addEventListener('click', () => {
  stopTimer();
  remainingMs = currentDuration * 1000;
  updateDisplay();
});

// 临时测试选项：切换 25 分钟 / 测试 5 秒
durationBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const seconds = Number(btn.dataset.seconds);
    if (!Number.isFinite(seconds) || seconds <= 0) return;

    currentDuration = seconds;
    stopTimer();
    remainingMs = currentDuration * 1000;
    updateDisplay();

    durationBtns.forEach((item) => item.classList.toggle('active', item === btn));
  });
});

// === 任务清单逻辑 ===
function renderTasks() {
  todoList.innerHTML = '';
  todoEmpty.style.display = tasks.length === 0 ? 'block' : 'none';

  tasks.forEach((task) => {
    const isActive = task.id === activeTaskId;
    const li = document.createElement('li');
    li.className = 'todo-item';
    if (task.completed) li.classList.add('completed');
    if (isActive) li.classList.add('active');
    li.addEventListener('click', () => selectActiveTask(task.id));

    const mainEl = document.createElement('div');
    mainEl.className = 'todo-main';

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'todo-check';
    checkBtn.setAttribute('aria-label', task.completed ? '取消完成' : '标记完成');
    checkBtn.setAttribute('aria-pressed', String(task.completed));
    checkBtn.textContent = task.completed ? '✓' : '';
    checkBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleTask(task.id);
    });

    const textEl = document.createElement('span');
    textEl.className = 'todo-text';
    textEl.textContent = task.text;

    mainEl.appendChild(checkBtn);
    mainEl.appendChild(textEl);

    const metaEl = document.createElement('div');
    metaEl.className = 'todo-meta';

    if (task.pomodoros > 0) {
      const pomoEl = document.createElement('span');
      pomoEl.className = 'todo-pomo';
      pomoEl.textContent = `🍅 x${task.pomodoros}`;
      metaEl.appendChild(pomoEl);
    }

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-delete';
    deleteBtn.textContent = '删除';
    deleteBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      deleteTask(task.id);
    });

    metaEl.appendChild(deleteBtn);

    li.appendChild(mainEl);
    li.appendChild(metaEl);
    todoList.appendChild(li);
  });

  updateFocusStatus();
}

function selectActiveTask(id) {
  activeTaskId = activeTaskId === id ? null : id;
  saveActiveTaskId();
  renderTasks();
}

function addTask(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  tasks.push({
    id: Date.now() + Math.random(),
    text: trimmed,
    completed: false,
    pomodoros: 0,
  });
  saveTasks();
  renderTasks();
}

function toggleTask(id) {
  tasks = tasks.map((task) =>
    task.id === id ? { ...task, completed: !task.completed } : task
  );
  saveTasks();
  renderTasks();
}

function deleteTask(id) {
  tasks = tasks.filter((task) => task.id !== id);
  if (activeTaskId === id) {
    activeTaskId = null;
    saveActiveTaskId();
  }
  saveTasks();
  renderTasks();
}

todoForm.addEventListener('submit', (event) => {
  event.preventDefault();
  addTask(todoInput.value);
  todoInput.value = '';
  todoInput.focus();
});

// 初始化界面
applyTheme(currentTheme);
updateDisplay();
renderTasks();
