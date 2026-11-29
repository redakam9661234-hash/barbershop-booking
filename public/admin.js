let adminPassword = null;
let daysData = [];
let selectedDate = null; // null = كل الأيام

const loginScreen = document.getElementById('loginScreen');
const panelScreen = document.getElementById('panelScreen');
const loginError = document.getElementById('loginError');
const dayTabsEl = document.getElementById('dayTabs');
const bkListEl = document.getElementById('bkList');

document.getElementById('loginBtn').addEventListener('click', tryLogin);
document.getElementById('passwordInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') tryLogin();
});

async function tryLogin() {
  const pwd = document.getElementById('passwordInput').value;
  const res = await fetch('/api/admin/bookings?password=' + encodeURIComponent(pwd));
  if (!res.ok) {
    loginError.style.display = 'block';
    return;
  }
  adminPassword = pwd;
  loginScreen.classList.add('hidden');
  panelScreen.classList.remove('hidden');
  await loadDays();
  loadBookings();
}

async function loadDays() {
  const res = await fetch('/api/days');
  const data = await res.json();
  daysData = data.days;
  dayTabsEl.innerHTML = '';

  const allTab = document.createElement('div');
  allTab.className = 'day-tab active';
  allTab.innerHTML = `<div class="wd">الكل</div><div class="lb">كل الأيام</div>`;
  allTab.addEventListener('click', () => { selectedDate = null; refreshTabs(); loadBookings(); });
  dayTabsEl.appendChild(allTab);

  daysData.forEach(d => {
    const el = document.createElement('div');
    el.className = 'day-tab';
    el.dataset.date = d.date;
    el.innerHTML = `<div class="wd">${d.weekday}</div><div class="lb">${d.label}</div>`;
    el.addEventListener('click', () => { selectedDate = d.date; refreshTabs(); loadBookings(); });
    dayTabsEl.appendChild(el);
  });
}

function refreshTabs() {
  document.querySelectorAll('.day-tab').forEach(t => {
    t.classList.toggle('active', (t.dataset.date || null) === selectedDate);
  });
}

async function loadBookings() {
  bkListEl.innerHTML = '<p class="empty">جارِ التحميل...</p>';
  let url = '/api/admin/bookings?password=' + encodeURIComponent(adminPassword);
  if (selectedDate) url += '&date=' + encodeURIComponent(selectedDate);

  const res = await fetch(url);
  const data = await res.json();

  if (!data.bookings || data.bookings.length === 0) {
    bkListEl.innerHTML = '<p class="empty">لا توجد حجوزات</p>';
    return;
  }

  bkListEl.innerHTML = '';
  data.bookings.forEach(b => {
    const dayObj = daysData.find(d => d.date === b.date);
    const dayLabel = dayObj ? `${dayObj.weekday} ${dayObj.label}` : b.date;
    const row = document.createElement('div');
    row.className = 'bk-row';
    row.innerHTML = `
      <div class="info">
        <b>${escapeHtml(b.name)}</b>
        <span>${escapeHtml(b.phone)} · ${dayLabel} — ${formatHour(b.hour)}</span>
      </div>
      <button data-id="${b.id}">إلغاء</button>
    `;
    row.querySelector('button').addEventListener('click', () => cancelBooking(b.id));
    bkListEl.appendChild(row);
  });
}

async function cancelBooking(id) {
  if (!confirm('متأكد تريد تلغي هذا الحجز؟')) return;
  await fetch('/api/admin/cancel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, password: adminPassword })
  });
  loadBookings();
}

function formatHour(h) {
  const period = h >= 12 ? 'مساءً' : 'صباحًا';
  const h12 = h > 12 ? h - 12 : h;
  return `${h12}:00 ${period}`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
