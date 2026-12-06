const express = require('express');
const path = require('path');
const fs = require('fs');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const BOOKINGS_FILE = path.join(DATA_DIR, 'bookings.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(BOOKINGS_FILE)) fs.writeFileSync(BOOKINGS_FILE, '[]');

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS pre lokálne testovanie
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Serve static files from outputs folder
app.use(express.static(path.join(__dirname, 'outputs')));

// Nodemailer transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER || 'placeholder@example.com',
    pass: process.env.SMTP_PASS || 'placeholder-password'
  }
});

transporter.verify()
  .then(() => console.log('✅ SMTP pripojenie OK'))
  .catch(err => console.warn('⚠️ SMTP overenie zlyhalo:', err.message));

// Helpers
function readBookings() {
  try {
    return JSON.parse(fs.readFileSync(BOOKINGS_FILE, 'utf8'));
  } catch { return []; }
}

function writeBookings(bookings) {
  fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(bookings, null, 2));
}

// API: Vytvorenie rezervácie
app.post('/api/book', (req, res) => {
  const booking = req.body;

  console.log('--- NOVÁ REZERVÁCIA PRIJATÁ ---');
  console.log(`Kód: ${booking.code}`);
  console.log(`Zákazník: ${booking.customerName} (${booking.customerPhone}, ${booking.customerEmail})`);
  console.log(`Vozidlo: ${booking.car}`);
  console.log(`Služba ID: ${booking.serviceId}`);
  console.log(`Termín: ${new Date(booking.start).toLocaleString('sk-SK')}`);
  console.log(`Poznámka: ${booking.note || 'Žiadna'}`);
  console.log('--------------------------------');

  // Ulož do súboru (pre admin panel)
  const bookings = readBookings();
  const newBooking = {
    id: 'b_' + Date.now(),
    code: booking.code,
    serviceId: booking.serviceId,
    serviceName: booking.serviceName,
    customerName: booking.customerName,
    customerPhone: booking.customerPhone,
    customerEmail: booking.customerEmail,
    car: booking.car,
    note: booking.note,
    start: booking.start,
    end: booking.end,
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  bookings.unshift(newBooking);
  writeBookings(bookings);

  // Okamžitá odpoveď – e-maily idú na pozadí
  res.json({ success: true, code: booking.code, message: 'Rezervácia uložená, e-maily sa odosielajú.' });

  // Fire-and-forget e-maily (neblokujú odpoveď)
  sendConfirmationEmails(booking).catch(err => {
    console.error('❌ Chyba pri odosielaní e-mailov (background):', err);
  });
});

async function sendConfirmationEmails(booking) {
  try {
    const baseUrl = process.env.BASE_URL || 'https://c4r-autoservis.onrender.com';
    const trackUrl = `${baseUrl}/track.html?code=${booking.code}`;

    // E-mail zákazníkovi
    await transporter.sendMail({
      from: `"C4R Autoservis" <${process.env.SMTP_USER}>`,
      to: booking.customerEmail,
      subject: `Potvrdenie rezervácie ${booking.code} – C4R Autoservis`,
      text: `Ďakujeme za rezerváciu, ${booking.customerName}.\n\nVaša rezervácia bola prijatá:\n---------------------------\nKód rezervácie: ${booking.code}\nSlužba: ${booking.serviceName || 'Vybraná služba'}\nTermín: ${new Date(booking.start).toLocaleString('sk-SK')}\nVozidlo: ${booking.car}\nPoznámka: ${booking.note || 'Žiadna'}\n\nSledovať stav rezervácie: ${trackUrl}\n\nV prípade zmeny termínu nás prosím kontaktujte telefónne.\n\nS úctou,\nC4R Autoservis, Košice-Šaca`
    });

    // E-mail autoservisu
    const shopEmail = process.env.SHOP_EMAIL || process.env.SMTP_USER;
    await transporter.sendMail({
      from: `"C4R Autoservis – Systém" <${process.env.SMTP_USER}>`,
      to: shopEmail,
      subject: `🔔 Nová rezervácia ${booking.code} – ${booking.customerName}`,
      text: `Nová rezervácia cez web:\n---------------------------\nKód: ${booking.code}\nZákazník: ${booking.customerName}\nTelefón: ${booking.customerPhone}\nE-mail: ${booking.customerEmail}\nVozidlo: ${booking.car}\nSlužba: ${booking.serviceName || booking.serviceId}\nTermín: ${new Date(booking.start).toLocaleString('sk-SK')}\nPoznámka: ${booking.note || 'Žiadna'}\nVytvorené: ${new Date().toLocaleString('sk-SK')}`
    });
    console.log(`✅ E-maily pre ${booking.code} odoslané`);
  } catch (err) {
    console.error('❌ Chyba pri odosielaní e-mailov:', err);
  }
}

// API: Zoznam rezervácií pre admin
app.get('/api/bookings', (req, res) => {
  res.json(readBookings());
});

// API: Aktualizácia stavu rezervácie
app.patch('/api/bookings/:id', (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const bookings = readBookings();
  const idx = bookings.findIndex(b => b.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  bookings[idx].status = status;
  writeBookings(bookings);
  res.json({ success: true, booking: bookings[idx] });
});

// API: Vymazanie rezervácie
app.delete('/api/bookings/:id', (req, res) => {
  const { id } = req.params;
  let bookings = readBookings();
  const idx = bookings.findIndex(b => b.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const deleted = bookings.splice(idx, 1)[0];
  writeBookings(bookings);
  res.json({ success: true, deleted });
});

// Health check
app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`🚀 C4R Autoservis server beží na porte ${PORT}`);
});