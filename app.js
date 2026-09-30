const ledgerBody = document.getElementById('ledgerBody');
const resumeBtn = document.getElementById('resumeBtn');
const livePill = document.getElementById('livePill');
const MAX_ROWS = 100;
const items = Object.create(null);
let paused = false;

function fmtMoney(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value));
}

function updateStats(stats = {}) {
  document.getElementById('statTotal').textContent = stats.total ?? 0;
  document.getElementById('statAllow').textContent = stats.allow ?? 0;
  document.getElementById('statVerify').textContent = stats.fgv_lock ?? 0;
  document.getElementById('statFreeze').textContent = stats.freeze ?? 0;
}

function addRow(result, prepend = true) {
  if (!result?.transaction || !result?.decision) return;
  const t = result.transaction;
  const action = String(result.decision.action || 'unknown').toLowerCase();
  items[t.id] = result;

  const row = document.createElement('div');
  row.className = `ledger-row ${action}`;
  row.dataset.id = t.id;
  const values = [
    { text: t.ts, className: 'cell-muted' },
    { text: t.id, className: 'cell-muted' },
    { text: '', className: 'who' },
    { text: fmtMoney(t.amount) },
    { text: `${Math.round((result.decision.fraud_confidence || 0) * 100)}%`, className: 'cell-conf' },
    { text: '', className: '' },
  ];
  for (const value of values) {
    const cell = document.createElement('span');
    if (value.className) cell.className = value.className;
    if (value.className === 'who') {
      const names = document.createElement('span');
      names.className = 'names';
      names.textContent = `${t.user_name} → ${t.beneficiary_name}`;
      const ids = document.createElement('span');
      ids.className = 'ids';
      ids.textContent = `${t.user_id} → ${t.beneficiary_id}`;
      cell.append(names, ids);
    } else if (value === values[5]) {
      const tag = document.createElement('span');
      tag.className = `action-tag ${action}`;
      tag.textContent = action.replaceAll('_', ' ');
      cell.append(tag);
    } else {
      cell.textContent = value.text;
    }
    row.append(cell);
  }
  row.addEventListener('click', () => selectRow(t.id, true));
  if (prepend) ledgerBody.prepend(row); else ledgerBody.append(row);
  while (ledgerBody.children.length > MAX_ROWS) ledgerBody.lastElementChild.remove();
}

function setPaused(state) {
  paused = state;
  resumeBtn.classList.toggle('hidden', !paused);
  livePill.classList.toggle('paused', paused);
  livePill.querySelector('span:last-child').textContent = paused ? 'FEED PAUSED' : 'SIMULATED FEED';
}

function selectRow(id, userClicked) {
  document.querySelectorAll('.ledger-row').forEach((row) => row.classList.toggle('selected', row.dataset.id === id));
  renderTrace(items[id]);
  if (userClicked) setPaused(true);
}

resumeBtn.addEventListener('click', () => setPaused(false));

function renderTrace(result) {
  if (!result) return;
  document.getElementById('traceEmpty').classList.add('hidden');
  document.getElementById('traceContent').classList.remove('hidden');
  const t = result.transaction;
  const traceTx = document.getElementById('traceTx');
  traceTx.replaceChildren();
  const from = document.createElement('b'); from.textContent = `${t.user_name} (${t.user_id})`;
  const to = document.createElement('b'); to.textContent = `${t.beneficiary_name} (${t.beneficiary_id})`;
  traceTx.append(from, document.createTextNode(` → ${to.textContent} · ${fmtMoney(t.amount)} · ${t.ts}`));

  const signals = result.signals || {};
  setNode('nodeBehavior', signals.behavior_score);
  setNode('nodeBeneficiary', signals.beneficiary_risk);
  setNode('nodeGraph', signals.graph_score);
  const models = result.models || {};
  setNode('nodeClassifier', result.decision.pattern_type === 'unknown' ? 0 : models.classifier_prob);
  setNode('nodeAnomaly', models.anomaly_score);

  const confidence = Number(result.decision.fraud_confidence || 0);
  const pct = Math.round(confidence * 100);
  document.getElementById('gaugeValue').textContent = `${pct}%`;
  document.getElementById('gaugeFill').style.width = `${100 - pct}%`;
  const badge = document.getElementById('actionBadge');
  const action = String(result.decision.action || 'unknown').toLowerCase();
  badge.textContent = `${action.replaceAll('_', ' ')}: ${result.decision.action_desc || ''}`;
  badge.className = `action-badge action-tag ${action}`;

  const note = document.getElementById('patternNote');
  note.replaceChildren();
  note.style.display = 'block';
  if (action === 'fgv_lock' && result.fgv_data) {
    const fgv = result.fgv_data;
    const heading = document.createElement('strong');
    heading.textContent = 'FGV Lock simulation';
    const message = document.createElement('p');
    message.textContent = 'The amount is shown as temporary credits in this demo. A real banking service is not connected.';
    note.append(heading, message);
    const callState = document.createElement('p');
    callState.textContent = fgv.call_active
      ? 'Simulated call state: active. The code stays hidden until the sender ends the call.'
      : 'Simulated call state: ended. The code can be viewed.';
    note.append(callState);
    const codeLine = document.createElement('p');
    const codeLabel = document.createElement('span');
    codeLabel.textContent = 'Sender FGV code: ';
    const codeValue = document.createElement('strong');
    const validCode = /^\d{6}$/.test(String(fgv.code || '')) ? String(fgv.code) : '------';
    codeValue.textContent = fgv.call_active ? '••••••' : validCode;
    codeLine.append(codeLabel, codeValue);
    note.append(codeLine);
    if (fgv.call_active) {
      const reveal = document.createElement('button');
      reveal.type = 'button';
      reveal.className = 'call-end-demo';
      reveal.textContent = 'Simulate sender ending the call';
      reveal.addEventListener('click', () => {
        codeValue.textContent = validCode;
        callState.textContent = 'Demo call state changed to ended. The code is now visible.';
        reveal.remove();
      }, { once: true });
      note.append(reveal);
      const disclaimer = document.createElement('small');
      disclaimer.textContent = 'Simulation control only. The prototype does not detect phone calls.';
      note.append(disclaimer);
    }
  } else if (result.decision.pattern_type === 'known') {
    note.textContent = 'Known generated pattern. The classifier recognizes a pattern represented in its synthetic training examples.';
  } else if (result.decision.pattern_type === 'unknown') {
    note.textContent = 'Novel generated pattern. The anomaly detector reports behavior outside its synthetic normal training sample.';
  } else {
    note.style.display = 'none';
  }

  const chips = document.getElementById('explanationChips');
  chips.replaceChildren();
  for (const reason of (result.explanation || [])) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = reason;
    chips.append(chip);
  }
}

function setNode(id, value) {
  const element = document.getElementById(id);
  element.querySelector('.flow-node-val').textContent = `${Math.round((Number(value) || 0) * 100)}%`;
}

// Public Pages build: synthetic events are generated in this browser. This
// keeps the live demonstration interactive without implying a bank connection.
const demoStats = { total: 0, allow: 0, fgv_lock: 0, freeze: 0 };
let sequence = 0;
let firstSelectionMade = false;
const demoSenders = [
  ['Arun Kumar', 'U2041'], ['Divya Raj', 'U2016'], ['Karthik Iyer', 'U2028'],
  ['Priya Nair', 'U2033'], ['Meena Rao', 'U2007'], ['Naveen Reddy', 'U2049'],
  ['Kavya Menon', 'U2011'], ['Ramesh Pillai', 'U2020'], ['Anitha Sharma', 'U2054'],
  ['Vikram Iyer', 'U2003'], ['Lakshmi Chandran', 'U2037'], ['Suresh Krishnan', 'U2024']
];
const demoRecipients = [
  ['Northside Care Clinic', 'AC104821'], ['Harbor Utilities', 'AC103172'],
  ['Greenline Pharmacy', 'AC100932'], ['City Learning Trust', 'AC102054'],
  ['Metro Services', 'AC103880'], ['Riverbend Supplies', 'AC101467'],
  ['Sunrise Medical Centre', 'AC104099'], ['Oakfield Housing', 'AC100518'],
  ['Community Food Network', 'AC102607'], ['Westgate Diagnostics', 'AC103044']
];
const reasonsByAction = {
  allow: ['Known beneficiary history', 'Device pattern is familiar', 'Amount is within the usual range'],
  fgv_lock: ['New beneficiary or limited history', 'Transfer differs from the usual amount', 'Device or network context changed'],
  freeze: ['Several unusual signals appeared together', 'New device and unfamiliar network', 'Beneficiary graph needs review']
};

function makeSyntheticEvent() {
  const roll = Math.random();
  const action = roll < 0.62 ? 'allow' : roll < 0.94 ? 'fgv_lock' : 'freeze';
  const confidence = action === 'allow'
    ? 0.04 + Math.random() * 0.25
    : action === 'fgv_lock'
      ? 0.32 + Math.random() * 0.53
      : 0.90 + Math.random() * 0.09;
  const sender = demoSenders[Math.floor(Math.random() * demoSenders.length)];
  const recipient = demoRecipients[Math.floor(Math.random() * demoRecipients.length)];
  const elevated = action !== 'allow';
  const randSignal = (high) => high ? 0.35 + Math.random() * 0.62 : Math.random() * 0.34;
  const now = new Date();
  const result = {
    transaction: {
      id: `TX-${String(++sequence).padStart(5, '0')}`,
      ts: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
      user_name: sender[0], user_id: sender[1],
      beneficiary_name: recipient[0], beneficiary_id: recipient[1],
      amount: action === 'allow'
        ? Math.round((350 + Math.random() * 14500) / 50) * 50
        : Math.round((12000 + Math.random() * (action === 'freeze' ? 165000 : 85000)) / 500) * 500
    },
    signals: {
      behavior_score: randSignal(elevated),
      beneficiary_risk: randSignal(elevated),
      graph_score: randSignal(action === 'freeze')
    },
    models: {
      classifier_prob: randSignal(action === 'freeze'),
      anomaly_score: randSignal(elevated)
    },
    decision: {
      action, fraud_confidence: confidence,
      pattern_type: Math.random() < 0.55 ? 'known' : 'unknown',
      action_desc: action === 'allow'
        ? 'Generated activity falls within the illustrative normal range.'
        : action === 'fgv_lock'
          ? 'Held as temporary credits in this simulation while receiver verification is illustrated.'
          : 'High illustrative risk. Shown as frozen for manual review in this simulation.'
    },
    explanation: [...reasonsByAction[action]].sort(() => Math.random() - 0.5).slice(0, action === 'allow' ? 2 : 3)
  };
  if (action === 'fgv_lock') {
    result.fgv_data = {
      code: String(Math.floor(100000 + Math.random() * 900000)),
      call_active: Math.random() < 0.28,
      time_limit: 60
    };
  }
  return result;
}

function pushSyntheticEvent() {
  if (paused) return;
  const event = makeSyntheticEvent();
  demoStats.total += 1;
  demoStats[event.decision.action] += 1;
  updateStats(demoStats);
  addRow(event, true);
  if (!firstSelectionMade) {
    firstSelectionMade = true;
    selectRow(event.transaction.id, false);
  }
}

livePill.querySelector('span:last-child').textContent = 'LIVE SIMULATION';
for (let i = 0; i < 7; i += 1) window.setTimeout(pushSyntheticEvent, i * 180);
window.setInterval(pushSyntheticEvent, 1450);

// The opt-in remains in this page only. It is not sent to the demo backend.
(function initCustomerDemo() {
  const form = document.getElementById('customerOptIn');
  if (!form) return;
  const approval = document.getElementById('customerApproval');
  const customerName = document.getElementById('customerName');
  const demoBank = document.getElementById('demoBank');
  const demoAccount = document.getElementById('demoAccount');
  const consent = document.getElementById('customerConsent');
  const result = document.getElementById('approvalResult');
  const choices = [document.getElementById('approveSample'), document.getElementById('declineSample')];

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity() || !consent.checked) return;
    document.getElementById('welcomeTitle').textContent = `Welcome, ${customerName.value.trim()}`;
    document.getElementById('approvalBank').textContent = demoBank.value;
    document.getElementById('approvalAccount').textContent = `Demo reference ···· ${demoAccount.value}`;
    result.textContent = '';
    choices.forEach((button) => { button.disabled = false; });
    form.classList.add('hidden');
    approval.classList.remove('hidden');
    approval.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  choices.forEach((button) => button.addEventListener('click', () => {
    const approved = button.id === 'approveSample';
    result.textContent = approved
      ? 'You approved this fictional sample. No payment was sent or moved.'
      : 'You declined this fictional sample. No payment was sent or moved.';
    choices.forEach((choice) => { choice.disabled = true; });
  }));

  document.getElementById('resetCustomerDemo').addEventListener('click', () => {
    approval.classList.add('hidden');
    form.classList.remove('hidden');
    form.reset();
    customerName.focus();
  });
})();

// ThreeUI Structure Flow / Fluid Field inspiration, reinterpreted as a local
// cyan-teal flow visualization. Pointer position influences the field only;
// the site does not draw or animate a custom cursor.
(function initFluidField() {
  const canvas = document.getElementById('flowCanvas');
  if (!canvas) return;
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pointer = { x: 0.73, y: 0.50, targetX: 0.73, targetY: 0.50 };
  let width = 0, height = 0, raf = 0, frame = 0;
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.6);
    width = canvas.clientWidth; height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (reduceMotion) draw(0);
  };
  const draw = (time) => {
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    pointer.x += (pointer.targetX - pointer.x) * 0.025;
    pointer.y += (pointer.targetY - pointer.y) * 0.025;
    const t = time * 0.00022;
    const lines = Math.max(28, Math.min(52, Math.floor(width / 23)));
    for (let row = 0; row < lines; row++) {
      const base = row / (lines - 1);
      context.beginPath();
      let started = false;
      for (let step = 0; step <= 90; step++) {
        const x = width * (0.36 + step / 90 * 0.68);
        const nx = x / width;
        const waveA = Math.sin(nx * 7.2 + base * 9.0 + t) * 0.042;
        const waveB = Math.sin(nx * 15.3 - base * 5.5 - t * 0.72) * 0.018;
        const dx = nx - pointer.x, dy = base - pointer.y;
        const influence = Math.exp(-(dx * dx * 10 + dy * dy * 17)) * 0.06;
        const y = (base + waveA + waveB + influence * Math.sin(nx * 21 + t * 1.4)) * height;
        if (!started) { context.moveTo(x, y); started = true; } else context.lineTo(x, y);
      }
      const alpha = 0.08 + (row % 7 === 0 ? 0.17 : 0) + 0.025 * Math.sin(row * .5 + t);
      context.strokeStyle = `rgba(${row % 4 === 0 ? '86,198,177' : '113,177,201'},${Math.max(.045,alpha)})`;
      context.lineWidth = row % 7 === 0 ? 1.3 : .65;
      context.stroke();
    }
    if (!reduceMotion) raf = requestAnimationFrame(draw);
  };
  canvas.addEventListener('pointermove', (event) => {
    const bounds = canvas.getBoundingClientRect();
    pointer.targetX = (event.clientX - bounds.left) / bounds.width;
    pointer.targetY = (event.clientY - bounds.top) / bounds.height;
  }, { passive: true });
  canvas.addEventListener('pointerleave', () => { pointer.targetX = .73; pointer.targetY = .5; }, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  resize();
  if (!reduceMotion) raf = requestAnimationFrame(draw);
  window.addEventListener('pagehide', () => cancelAnimationFrame(raf), { once: true });
})();
