// ============================================================
//  JS Event Loop Visualizer — script.js
// ============================================================

const codeInput       = document.getElementById('code-input');
const btnRun          = document.getElementById('btn-run');
const btnStep         = document.getElementById('btn-step');
const btnReset        = document.getElementById('btn-reset');
const btnClearConsole = document.getElementById('btn-clear-console');
const speedSlider     = document.getElementById('speed');
const speedVal        = document.getElementById('speed-val');
const consoleOutput   = document.getElementById('console-output');
const callstackEl     = document.getElementById('callstack');
const microtaskEl     = document.getElementById('microtask-queue');
const taskqueueEl     = document.getElementById('task-queue');
const loopRing        = document.getElementById('loop-ring');
const statusText      = document.getElementById('status-text');
const statusDot       = document.getElementById('status-dot');
const stepCount       = document.getElementById('step-count');
const boxCallstack    = document.getElementById('box-callstack');
const boxMicrotask    = document.getElementById('box-microtask');
const boxTaskqueue    = document.getElementById('box-taskqueue');

let steps      = [];
let stepIndex  = 0;
let autoTimer  = null;
let isRunning  = false;
let lastLogLen = 0;

// ============================================================
//  Speed label
// ============================================================
speedSlider.addEventListener('input', () => {
  const v = parseInt(speedSlider.value);
  if (v < 600)       speedVal.textContent = 'fast';
  else if (v < 1400) speedVal.textContent = 'normal';
  else               speedVal.textContent = 'slow';
});

// ============================================================
//  BUILD STEPS  — simulate the event loop
// ============================================================
function buildSteps(code) {
  const steps      = [];
  const callStack  = [];
  const microtasks = [];
  const taskQueue  = [];
  const logs       = [];
  let   stepId     = 0;
  let   taskOrd    = 1;
  let   microOrd   = 1;

  function snap(status, highlight = null) {
    steps.push({
      id: stepId++,
      callStack:  [...callStack],
      microtasks: microtasks.map(t => ({ ...t })),
      taskQueue:  taskQueue.map(t => ({ ...t })),
      logs:       [...logs],
      status,
      highlight,
    });
  }

  // ---- Fake globals ----
  const fakeConsole = {
    log:   (...a) => logs.push({ type: 'log',   msg: a.map(fmt).join(' ') }),
    warn:  (...a) => logs.push({ type: 'warn',  msg: a.map(fmt).join(' ') }),
    error: (...a) => logs.push({ type: 'error', msg: a.map(fmt).join(' ') }),
    info:  (...a) => logs.push({ type: 'info',  msg: a.map(fmt).join(' ') }),
  };

  function fmt(v) {
    if (v === null)      return 'null';
    if (v === undefined) return 'undefined';
    if (typeof v === 'object') { try { return JSON.stringify(v); } catch(_) { return String(v); } }
    return String(v);
  }

  const pendingTimeouts    = [];
  const pendingMicrotasks  = [];

  function fakeSetTimeout(cb, delay = 0) {
    const label = `setTimeout(${delay}ms)`;
    pendingTimeouts.push({ cb, delay, label: `${label} #${taskOrd++}` });
  }

  function fakeQueueMicrotask(cb) {
    pendingMicrotasks.push({ cb, label: `queueMicrotask #${microOrd++}`, value: undefined });
  }

  // Simplified Promise that captures .then chains
  class FakePromise {
    constructor(executor) {
      this._value    = undefined;
      this._settled  = false;
      this._label    = `Promise`;
      try {
        executor(
          (v) => { this._value = v; this._settled = true; },
          ()  => {}
        );
      } catch(_) {}
    }
    then(onFulfilled) {
      const child   = new FakePromise(() => {});
      child._label  = `Promise.then #${microOrd++}`;
      child._value  = undefined;
      pendingMicrotasks.push({
        cb:    () => { if (typeof onFulfilled === 'function') onFulfilled(this._value); },
        label: child._label,
        value: this._value,
      });
      return child;
    }
    catch(onRejected) { return this; }
    finally(cb)       { return this; }
    static resolve(v) {
      const p = new FakePromise(res => res(v));
      p._label = `Promise.resolve #${microOrd++}`;
      return p;
    }
    static reject()   { return new FakePromise(() => {}); }
    static all(arr)   { return FakePromise.resolve(arr.map(() => undefined)); }
    static allSettled(arr) { return FakePromise.resolve([]); }
    static race(arr)  { return FakePromise.resolve(undefined); }
    static any(arr)   { return FakePromise.resolve(undefined); }
  }

  // ---- Run synchronous top-level ----
  snap('Parsing script…', null);

  try {
    const fn = new Function('console', 'setTimeout', 'Promise', 'queueMicrotask', `"use strict";\n${code}`);
    callStack.push('(main)');
    snap('Script entered — main context pushed to call stack', 'callstack');
    fn(fakeConsole, fakeSetTimeout, FakePromise, fakeQueueMicrotask);
    snap('Synchronous code done', 'callstack');
    callStack.pop();
    snap('Call stack cleared — synchronous phase complete', null);
  } catch (e) {
    logs.push({ type: 'error', msg: `Uncaught: ${e.message}` });
    callStack.length = 0;
    snap(`Error: ${e.message}`, null);
    return steps;
  }

  // ---- Drain microtasks ----
  const allMicro = [...pendingMicrotasks];
  allMicro.forEach(m => microtasks.push(m));

  if (microtasks.length) {
    snap('Event loop: call stack empty — checking microtask queue first', 'microtask');
  }

  while (microtasks.length) {
    const m = microtasks.shift();
    callStack.push(m.label);
    snap(`Dequeue microtask → ${m.label}`, 'microtask');
    try { m.cb(m.value); } catch(e) { logs.push({ type:'error', msg: String(e.message) }); }
    snap(`Executing: ${m.label}`, 'callstack');
    callStack.pop();
    snap(`${m.label} complete`, null);
    if (microtasks.length) snap('Microtask queue not empty — drain continues', 'microtask');
  }

  // ---- Drain task queue ----
  pendingTimeouts.sort((a, b) => a.delay - b.delay);
  pendingTimeouts.forEach(t => taskQueue.push(t));

  if (taskQueue.length) {
    snap('Microtasks empty — event loop picks next macrotask', 'taskqueue');
  }

  while (taskQueue.length) {
    const t = taskQueue.shift();
    snap(`Event loop: picked task → ${t.label}`, 'taskqueue');
    callStack.push(t.label);
    snap(`Executing task: ${t.label}`, 'callstack');
    try { t.cb(); } catch(e) { logs.push({ type:'error', msg: String(e.message) }); }
    callStack.pop();
    snap(`Task complete: ${t.label}`, null);

    // Check microtasks again after each task
    if (microtasks.length) {
      snap('After task: drain microtask queue', 'microtask');
      while (microtasks.length) {
        const m = microtasks.shift();
        callStack.push(m.label);
        snap(`Microtask → ${m.label}`, 'microtask');
        try { m.cb(m.value); } catch(e) { logs.push({ type:'error', msg: String(e.message) }); }
        callStack.pop();
        snap(`${m.label} done`, null);
      }
    }

    if (taskQueue.length) snap('Event loop: next macrotask', 'taskqueue');
  }

  snap('✓ Event loop idle — all queues empty', null);
  return steps;
}

// ============================================================
//  RENDER a step
// ============================================================
function renderStep(step) {
  // Call Stack
  callstackEl.innerHTML = '';
  if (!step.callStack.length) {
    callstackEl.innerHTML = '<div class="empty-msg">empty</div>';
  } else {
    [...step.callStack].reverse().forEach(frame => {
      const el = document.createElement('div');
      el.className = 'stack-frame';
      el.textContent = frame;
      callstackEl.appendChild(el);
    });
  }

  // Microtask Queue
  microtaskEl.innerHTML = '';
  if (!step.microtasks.length) {
    microtaskEl.innerHTML = '<div class="empty-msg">empty</div>';
  } else {
    step.microtasks.forEach((m, i) => {
      const el = document.createElement('div');
      el.className = 'queue-item microtask';
      el.innerHTML = `${escHtml(m.label)}<span class="order-badge">${i+1}</span>`;
      microtaskEl.appendChild(el);
    });
  }

  // Task Queue
  taskqueueEl.innerHTML = '';
  if (!step.taskQueue.length) {
    taskqueueEl.innerHTML = '<div class="empty-msg">empty</div>';
  } else {
    step.taskQueue.forEach((t, i) => {
      const el = document.createElement('div');
      el.className = 'queue-item task';
      el.innerHTML = `${escHtml(t.label)}<span class="order-badge">${i+1}</span>`;
      taskqueueEl.appendChild(el);
    });
  }

  // Console
  renderConsole(step.logs);

  // Box highlights
  boxCallstack.classList.remove('active');
  boxMicrotask.classList.remove('active');
  boxTaskqueue.classList.remove('active');
  if (step.highlight === 'callstack') boxCallstack.classList.add('active');
  if (step.highlight === 'microtask') boxMicrotask.classList.add('active');
  if (step.highlight === 'taskqueue') boxTaskqueue.classList.add('active');

  // Event loop ring spin
  const busy = step.callStack.length || step.microtasks.length || step.taskQueue.length;
  loopRing.classList.toggle('spin', !!busy);

  // Status
  statusText.className = '';
  statusDot.className  = 'status-dot';
  statusText.textContent = step.status;
  if (step.status.startsWith('✓')) {
    statusText.className = 'done'; statusDot.className = 'status-dot done';
  } else if (step.status.toLowerCase().includes('error')) {
    statusText.className = 'error'; statusDot.className = 'status-dot error';
  } else if (busy) {
    statusText.className = 'running'; statusDot.className = 'status-dot running';
  }

  stepCount.textContent = `step ${stepIndex + 1} / ${steps.length}`;
}

function renderConsole(logs) {
  if (logs.length === lastLogLen) return;
  lastLogLen = logs.length;
  consoleOutput.innerHTML = '';
  const icons = { log:'›', info:'ℹ', warn:'⚠', error:'✖', system:'•' };
  logs.forEach(entry => {
    const line = document.createElement('div');
    line.className = `console-line console-${entry.type}`;
    line.innerHTML = `<span class="icon">${icons[entry.type]||'›'}</span><span>${escHtml(entry.msg)}</span>`;
    consoleOutput.appendChild(line);
  });
  consoleOutput.scrollTop = consoleOutput.scrollHeight;
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ============================================================
//  CONTROLS
// ============================================================
function getDelay() { return 2200 - parseInt(speedSlider.value); }

function startAuto() {
  stopAuto();
  autoTimer = setInterval(() => {
    if (stepIndex < steps.length - 1) {
      stepIndex++;
      renderStep(steps[stepIndex]);
    } else {
      stopAuto();
      setUi('done');
    }
  }, getDelay());
}
function stopAuto() { if (autoTimer) { clearInterval(autoTimer); autoTimer = null; } }

function setUi(state) {
  if (state === 'running') {
    isRunning = true;
    btnRun.textContent = '⏸ Pause';
    btnRun.disabled    = false;
    btnStep.disabled   = false;
  } else if (state === 'paused') {
    isRunning = false;
    btnRun.textContent = '▶ Resume';
    btnStep.disabled   = false;
  } else if (state === 'done') {
    isRunning = false;
    btnRun.textContent = '▶ Run';
    btnStep.disabled   = true;
  } else {
    isRunning = false;
    btnRun.textContent = '▶ Run';
    btnStep.disabled   = true;
  }
}

btnRun.addEventListener('click', () => {
  if (!steps.length) {
    steps = buildSteps(codeInput.value.trim());
    if (!steps.length) return;
    stepIndex  = 0;
    lastLogLen = 0;
    renderStep(steps[0]);
    setUi('running');
    startAuto();
  } else if (isRunning) {
    stopAuto();
    setUi('paused');
  } else {
    if (stepIndex >= steps.length - 1) {
      steps      = buildSteps(codeInput.value.trim());
      stepIndex  = 0;
      lastLogLen = 0;
      renderStep(steps[0]);
    }
    setUi('running');
    startAuto();
  }
});

btnStep.addEventListener('click', () => {
  stopAuto();
  setUi('paused');
  if (stepIndex < steps.length - 1) {
    stepIndex++;
    renderStep(steps[stepIndex]);
    if (stepIndex === steps.length - 1) setUi('done');
  }
});

btnReset.addEventListener('click', () => {
  stopAuto();
  steps = []; stepIndex = 0; lastLogLen = 0;
  setUi('idle');
  callstackEl.innerHTML  = '<div class="empty-msg">empty</div>';
  microtaskEl.innerHTML  = '<div class="empty-msg">empty</div>';
  taskqueueEl.innerHTML  = '<div class="empty-msg">empty</div>';
  consoleOutput.innerHTML = '';
  loopRing.classList.remove('spin');
  boxCallstack.classList.remove('active');
  boxMicrotask.classList.remove('active');
  boxTaskqueue.classList.remove('active');
  statusText.className   = '';
  statusDot.className    = 'status-dot';
  statusText.textContent = 'Ready — press Run to start';
  stepCount.textContent  = '';
});

btnClearConsole.addEventListener('click', () => {
  consoleOutput.innerHTML = '';
  lastLogLen = 0;
});

codeInput.addEventListener('input', () => {
  stopAuto();
  steps = []; stepIndex = 0; lastLogLen = 0;
  setUi('idle');
  statusText.textContent = 'Code changed — press Run';
  stepCount.textContent  = '';
});