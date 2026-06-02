const DAY_NAMES = ['日', '月', '火', '水', '木', '金', '土'];

let alarms = JSON.parse(localStorage.getItem('alarms') || '[]');
let ringingAlarmId = null;
let audioCtx = null;
let ringingNodes = [];
let snoozeTimeout = null;

// Clock
function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  document.getElementById('currentTime').textContent = `${hh}:${mm}:${ss}`;
  document.getElementById('currentDate').textContent = now.toLocaleDateString('ja-JP', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  });
  checkAlarms(now);
}

setInterval(updateClock, 1000);
updateClock();

// Check alarms
function checkAlarms(now) {
  if (ringingAlarmId !== null) return;
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = now.getSeconds();
  if (ss !== 0) return;

  const currentTime = `${hh}:${mm}`;
  const dayOfWeek = now.getDay();

  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    if (alarm.time !== currentTime) continue;
    if (alarm.days.length > 0 && !alarm.days.includes(dayOfWeek)) continue;
    triggerAlarm(alarm);
    break;
  }
}

function triggerAlarm(alarm) {
  ringingAlarmId = alarm.id;
  document.getElementById('ringTime').textContent = alarm.time;
  document.getElementById('ringLabel').textContent = alarm.label || 'アラーム';
  document.getElementById('ringOverlay').style.display = 'flex';

  const card = document.getElementById(`alarm-${alarm.id}`);
  if (card) card.classList.add('ringing');

  playAlarmSound();
}

function stopAlarm() {
  const card = document.getElementById(`alarm-${ringingAlarmId}`);
  if (card) card.classList.remove('ringing');

  // Disable one-shot alarms
  const alarm = alarms.find(a => a.id === ringingAlarmId);
  if (alarm && alarm.days.length === 0) {
    alarm.enabled = false;
    saveAlarms();
    renderAlarms();
  }

  ringingAlarmId = null;
  document.getElementById('ringOverlay').style.display = 'none';
  stopAlarmSound();

  if (snoozeTimeout) {
    clearTimeout(snoozeTimeout);
    snoozeTimeout = null;
  }
}

function snoozeAlarm() {
  stopAlarmSound();
  document.getElementById('ringOverlay').style.display = 'none';
  const card = document.getElementById(`alarm-${ringingAlarmId}`);
  if (card) card.classList.remove('ringing');

  const snoozedId = ringingAlarmId;
  ringingAlarmId = null;

  snoozeTimeout = setTimeout(() => {
    const alarm = alarms.find(a => a.id === snoozedId);
    if (alarm && alarm.enabled) triggerAlarm(alarm);
  }, 5 * 60 * 1000);
}

// Web Audio alarm sound
function playAlarmSound() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  function beep(startTime, freq, duration) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.4, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.start(startTime);
    osc.stop(startTime + duration);
    ringingNodes.push(osc);
  }

  function scheduleBeeps() {
    const t = audioCtx.currentTime;
    beep(t + 0.0, 880, 0.15);
    beep(t + 0.2, 880, 0.15);
    beep(t + 0.4, 1100, 0.3);
  }

  scheduleBeeps();
  const interval = setInterval(() => {
    if (ringingAlarmId === null) { clearInterval(interval); return; }
    scheduleBeeps();
  }, 900);
  ringingNodes._interval = interval;
}

function stopAlarmSound() {
  if (ringingNodes._interval) clearInterval(ringingNodes._interval);
  ringingNodes.forEach(n => { try { n.stop(); } catch(e) {} });
  ringingNodes = [];
}

// Add alarm
function addAlarm() {
  const timeVal = document.getElementById('timeInput').value;
  if (!timeVal) { alert('時刻を選んでください'); return; }

  const label = document.getElementById('labelInput').value.trim();
  const checked = [...document.querySelectorAll('.day-btn input:checked')];
  const days = checked.map(c => parseInt(c.value));

  const alarm = {
    id: Date.now(),
    time: timeVal,
    label,
    days,
    enabled: true
  };

  alarms.push(alarm);
  saveAlarms();
  renderAlarms();

  document.getElementById('timeInput').value = '';
  document.getElementById('labelInput').value = '';
  document.querySelectorAll('.day-btn input').forEach(c => c.checked = false);
}

function deleteAlarm(id) {
  alarms = alarms.filter(a => a.id !== id);
  saveAlarms();
  renderAlarms();
}

function toggleAlarm(id) {
  const alarm = alarms.find(a => a.id === id);
  if (alarm) alarm.enabled = !alarm.enabled;
  saveAlarms();
  renderAlarms();
}

function saveAlarms() {
  localStorage.setItem('alarms', JSON.stringify(alarms));
}

function renderAlarms() {
  const container = document.getElementById('alarmContainer');
  const emptyMsg = document.getElementById('emptyMsg');

  // Sort by time
  const sorted = [...alarms].sort((a, b) => a.time.localeCompare(b.time));

  const cards = sorted.map(alarm => {
    const daysHtml = alarm.days.length > 0
      ? alarm.days.map(d => `<span class="day-chip">${DAY_NAMES[d]}</span>`).join('')
      : '<span class="day-chip" style="background:#1a1a2e;color:#888;">一回</span>';

    return `
      <div class="alarm-card ${alarm.enabled ? '' : 'disabled'}" id="alarm-${alarm.id}">
        <div class="alarm-info">
          <div class="alarm-time-display">${alarm.time}</div>
          ${alarm.label ? `<div class="alarm-label-display">${alarm.label}</div>` : ''}
          <div class="alarm-days-display">${daysHtml}</div>
        </div>
        <div class="alarm-actions">
          <label class="toggle">
            <input type="checkbox" ${alarm.enabled ? 'checked' : ''} onchange="toggleAlarm(${alarm.id})" />
            <span class="toggle-slider"></span>
          </label>
          <button class="delete-btn" onclick="deleteAlarm(${alarm.id})">🗑</button>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = cards || '<p class="empty-msg" id="emptyMsg">アラームがありません</p>';
}

renderAlarms();
