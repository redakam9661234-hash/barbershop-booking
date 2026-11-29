let selectedDate = null;
let selectedHour = null;
let daysData = [];

const dayTabsEl = document.getElementById('dayTabs');
const slotsEl = document.getElementById('slots');
const overlayEl = document.getElementById('overlay');
const modalSubEl = document.getElementById('modalSub');
const errorMsgEl = document.getElementById('errorMsg');
const nameInput = document.getElementById('custName');
const phoneInput = document.getElementById('custPhone');

async function init() {
  const res = await fetch('/api/days');
  const data = await res.json();
  document.getElementById('salonName').textContent = data.salonName;
  daysData = data.days;
  renderDayTabs();
  selectDay(daysData[0].date);
}

function renderDayTabs() {
  dayTabsEl.innerHTML = '';
  daysData.forEach(d => {
    const el = document.createElement('div');
    el.className = 'day-tab';
    el.dataset.date = d.date;
    el.innerHTML = `<div class="wd">${d.weekday}</div><div class="lb">${d.label}</div>`;
    el.addEventListener('click', () => selectDay(d.date));
    dayTabsEl.appendChild(el);
  });
}

function selectDay(date) {
  selectedDate = date;
  document.querySelectorAll('.day-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.date === date);
  });
  loadSlots();
}

async function loadSlots() {
  slotsEl.innerHTML = '<p class="empty">جارِ التحميل...</p>';
  const res = await fetch('/api/slots?date=' + encodeURIComponent(selectedDate));
  const data = await res.json();
  slotsEl.innerHTML = '';
  data.slots.forEach(s => {
    const el = document.createElement('div');
    el.className = 'slot' + (s.status === 'booked' ? ' booked' : '');
    el.innerHTML = `${s.label}<span class="tag">${s.status === 'booked' ? 'محجوز' : 'متاح'}</span>`;
    if (s.status !== 'booked') {
      el.addEventListener('click', () => openModal(s.hour, s.label));
    }
    slotsEl.appendChild(el);
  });
}

function openModal(hour, label) {
  selectedHour = hour;
  const dayObj = daysData.find(d => d.date === selectedDate);
  modalSubEl.textContent = `${dayObj.weekday} ${dayObj.label} — الساعة ${label}`;
  errorMsgEl.style.display = 'none';
  nameInput.value = '';
  phoneInput.value = '';
  overlayEl.classList.remove('hidden');
}

document.getElementById('cancelBtn').addEventListener('click', () => {
  overlayEl.classList.add('hidden');
});

document.getElementById('confirmBtn').addEventListener('click', async () => {
  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();
  if (name.length < 2) return showError('الرجاء إدخال اسم صحيح');
  if (phone.length < 6) return showError('الرجاء إدخال رقم هاتف صحيح');

  const res = await fetch('/api/book', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date: selectedDate, hour: selectedHour, name, phone })
  });
  const data = await res.json();

  if (!res.ok) {
    if (data.error === 'slot_taken') return showError('عذرًا، هذا الموعد تم حجزه للتو. اختر موعدًا آخر.');
    return showError('صار خطأ، حاول مرة ثانية.');
  }

  overlayEl.classList.add('hidden');
  loadSlots();
});

function showError(msg) {
  errorMsgEl.textContent = msg;
  errorMsgEl.style.display = 'block';
}

init();
