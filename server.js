require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'data', 'bookings.json');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change_me_123';
const SALON_NAME = process.env.SALON_NAME || 'صالون الحلاقة';
const PORT = process.env.PORT || 3000;

// ساعات الدوام: من 16:00 إلى 23:00 (آخر موعد يبدأ 22:00 وينتهي 23:00)
const OPEN_HOUR = 16;
const CLOSE_HOUR = 23;
const DAYS_AHEAD = 14; // كم يوم قدام يقدر الزبون يحجز بيها

function ensureDataFile() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ bookings: [] }, null, 2));
  }
}

function readData() {
  ensureDataFile();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    return { bookings: [] };
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function dateToISODate(d) {
  // YYYY-MM-DD بتوقيت محلي للسيرفر
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const WEEKDAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTH_AR = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];

// -------- API: قائمة الأيام المتاحة للحجز --------
app.get('/api/days', (req, res) => {
  const days = [];
  const base = todayISO();
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    days.push({
      date: dateToISODate(d),
      weekday: WEEKDAY_AR[d.getDay()],
      label: `${d.getDate()} ${MONTH_AR[d.getMonth()]}`
    });
  }
  res.json({ salonName: SALON_NAME, openHour: OPEN_HOUR, closeHour: CLOSE_HOUR, days });
});

// -------- API: حالة الساعات ليوم معيّن (بدون كشف أسماء الزبائن) --------
app.get('/api/slots', (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'missing_date' });

  const data = readData();
  const slots = [];
  for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
    const booked = data.bookings.find(b => b.date === date && b.hour === h && !b.cancelled);
    slots.push({
      hour: h,
      label: formatHourAr(h),
      status: booked ? 'booked' : 'available'
    });
  }
  res.json({ date, slots });
});

// -------- API: إنشاء حجز جديد --------
app.post('/api/book', (req, res) => {
  const { date, hour, name, phone } = req.body || {};

  if (!date || hour === undefined || !name || !phone) {
    return res.status(400).json({ error: 'missing_fields' });
  }
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'invalid_name' });
  }
  if (typeof phone !== 'string' || phone.trim().length < 6) {
    return res.status(400).json({ error: 'invalid_phone' });
  }
  const h = Number(hour);
  if (!Number.isInteger(h) || h < OPEN_HOUR || h >= CLOSE_HOUR) {
    return res.status(400).json({ error: 'invalid_hour' });
  }

  const data = readData();
  const already = data.bookings.find(b => b.date === date && b.hour === h && !b.cancelled);
  if (already) {
    return res.status(409).json({ error: 'slot_taken' });
  }

  const booking = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    date,
    hour: h,
    name: name.trim(),
    phone: phone.trim(),
    createdAt: new Date().toISOString(),
    cancelled: false
  };
  data.bookings.push(booking);
  writeData(data);

  res.json({ ok: true, booking: { date: booking.date, hour: booking.hour } });
});

// -------- لوحة تحكم صاحب الصالون --------
function checkAdmin(req, res, next) {
  const password = req.query.password || (req.body && req.body.password);
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'wrong_password' });
  }
  next();
}

app.get('/api/admin/bookings', checkAdmin, (req, res) => {
  const { date } = req.query;
  const data = readData();
  let list = data.bookings.filter(b => !b.cancelled);
  if (date) list = list.filter(b => b.date === date);
  list.sort((a, b) => (a.date + a.hour).localeCompare(b.date + b.hour));
  res.json({ bookings: list });
});

app.post('/api/admin/cancel', checkAdmin, (req, res) => {
  const { id } = req.body || {};
  if (!id) return res.status(400).json({ error: 'missing_id' });
  const data = readData();
  const b = data.bookings.find(x => x.id === id);
  if (!b) return res.status(404).json({ error: 'not_found' });
  b.cancelled = true;
  writeData(data);
  res.json({ ok: true });
});

function formatHourAr(h) {
  const period = h >= 12 ? 'مساءً' : 'صباحًا';
  const h12 = h > 12 ? h - 12 : h;
  return `${h12}:00 ${period}`;
}

app.listen(PORT, () => {
  console.log(`✅ ${SALON_NAME} booking server running on http://localhost:${PORT}`);
});
