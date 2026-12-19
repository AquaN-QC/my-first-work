// === 番茄钟逻辑 ===
const INITIAL_SECONDS = 25 * 60;

const timerEl = document.getElementById('timer');
const toggleBtn = document.getElementById('toggleBtn');
const resetBtn = document.getElementById('resetBtn');

let remainingSeconds = INITIAL_SECONDS;
let timerId = null;

function updateDisplay() {
  const minutes = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const seconds = String(remainingSeconds % 60).padStart(2, '0');
  timerEl.textContent = `${minutes}:${seconds}`;
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  toggleBtn.textContent = '开始';
}

toggleBtn.addEventListener('click', () => {
  if (timerId !== null) {
    stopTimer();
    return;
  }

  if (remainingSeconds <= 0) {
    remainingSeconds = INITIAL_SECONDS;
    updateDisplay();
  }

  toggleBtn.textContent = '暂停';
  timerId = setInterval(() => {
    remainingSeconds -= 1;
    updateDisplay();

    if (remainingSeconds <= 0) {
      stopTimer();
    }
  }, 1000);
});

resetBtn.addEventListener('click', () => {
  stopTimer();
  remainingSeconds = INITIAL_SECONDS;
  updateDisplay();
});

// === 任务清单逻辑（localStorage 持久化） ===
const STORAGE_KEY = 'pomodoro_tasks';

const todoForm = document.getElementById('todoForm');
const todoInput = document.getElementById('todoInput');
const todoList = document.getElementById('todoList');
const todoEmpty = document.getElementById('todoEmpty');

let tasks = loadTasks();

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
          (typeof item.id === 'number' || typeof item.id === 'string') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      )
      .map((item) => ({
        id: item.id,
        text: item.text.trim(),
        completed: Boolean(item.completed),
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

function renderTasks() {
  todoList.innerHTML = '';
  todoEmpty.style.display = tasks.length === 0 ? 'block' : 'none';

  tasks.forEach((task) => {
    const li = document.createElement('li');
    li.className = task.completed ? 'todo-item completed' : 'todo-item';

    const toggleEl = document.createElement('button');
    toggleEl.type = 'button';
    toggleEl.className = 'todo-toggle';
    toggleEl.setAttribute('aria-pressed', String(task.completed));
    toggleEl.addEventListener('click', () => toggleTask(task.id));

    const checkEl = document.createElement('span');
    checkEl.className = 'todo-check';
    checkEl.textContent = task.completed ? '✓' : '';

    const textEl = document.createElement('span');
    textEl.className = 'todo-text';
    textEl.textContent = task.text;

    toggleEl.appendChild(checkEl);
    toggleEl.appendChild(textEl);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-delete';
    deleteBtn.textContent = '删除';
    deleteBtn.addEventListener('click', () => deleteTask(task.id));

    li.appendChild(toggleEl);
    li.appendChild(deleteBtn);
    todoList.appendChild(li);
  });
}

function addTask(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  tasks.push({
    id: Date.now() + Math.random(),
    text: trimmed,
    completed: false,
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
  saveTasks();
  renderTasks();
}

todoForm.addEventListener('submit', (event) => {
  event.preventDefault();
  addTask(todoInput.value);
  todoInput.value = '';
  todoInput.focus();
});

renderTasks();
