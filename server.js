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

// Nodemailer transporter (podporuje port 587 STARTTLS aj port 465 SSL/TLS)
const isSecure = process.env.SMTP_SECURE === 'true';
const smtpPort = parseInt(process.env.SMTP_PORT) || (isSecure ? 465 : 587);

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
<<<<<<< HEAD
  port: smtpPort,
  secure: isSecure,
=======
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: true,
>>>>>>> 5e209bb3849051a5114b05e71c63867dce41531e
  auth: {
    user: process.env.SMTP_USER || 'placeholder@example.com',
    pass: process.env.SMTP_PASS || 'placeholder-password'
  }
});

let smtpReady = false;

transporter.verify()
  .then(() => {
    console.log('✅ SMTP pripojenie OK');
    smtpReady = true;
  })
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

// E-mail o zmene stavu rezervácie
async function sendStatusChangeEmails(booking, oldStatus, newStatus) {
  try {
    const baseUrl = process.env.BASE_URL || 'https://c4r-autoservis.onrender.com';
    const trackUrl = `${baseUrl}/track.html?code=${booking.code}`;

    const statusLabels = {
      pending: 'Čaká na potvrdenie',
      confirmed: 'Potvrdená',
      cancelled: 'Zrušená',
      completed: 'Dokončená'
    };

    const statusLabel = statusLabels[newStatus] || newStatus;

    // E-mail zákazníkovi
    await transporter.sendMail({
      from: `"C4R Autoservis" <${process.env.SMTP_USER}>`,
      to: booking.customerEmail,
      subject: `Zmena stavu rezervácie ${booking.code} – C4R Autoservis`,
      text: `Dobrý deň, ${booking.customerName}.\n\nStav vašej rezervácie sa zmenil:\n---------------------------\nKód rezervácie: ${booking.code}\nSlužba: ${booking.serviceName || 'Vybraná služba'}\nTermín: ${new Date(booking.start).toLocaleString('sk-SK')}\nVozidlo: ${booking.car}\nNový stav: ${statusLabel}\nPoznámka: ${booking.note || 'Žiadna'}\n\nSledovať stav rezervácie: ${trackUrl}\n\nS úctou,\nC4R Autoservis, Košice-Šaca`
    });

    // E-mail autoservisu
    const shopEmail = process.env.SHOP_EMAIL || process.env.SMTP_USER;
    await transporter.sendMail({
      from: `"C4R Autoservis – Systém" <${process.env.SMTP_USER}>`,
      to: shopEmail,
      subject: `🔄 Zmena stavu rezervácie ${booking.code} – ${booking.customerName}`,
      text: `Zmena stavu rezervácie cez web:\n---------------------------\nKód: ${booking.code}\nZákazník: ${booking.customerName}\nE-mail: ${booking.customerEmail}\nVozidlo: ${booking.car}\nSlužba: ${booking.serviceName || booking.serviceId}\nTermín: ${new Date(booking.start).toLocaleString('sk-SK')}\nPredošlý stav: ${oldStatus}\nNový stav: ${newStatus}\nZmenené: ${new Date().toLocaleString('sk-SK')}`
    });

    console.log(`✅ E-maily o zmene stavu pre ${booking.code} odoslané`);
  } catch (err) {
    console.error('❌ Chyba pri odosielaní e-mailov o zmene stavu:', err);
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
  const oldStatus = bookings[idx].status;
  bookings[idx].status = status;
  writeBookings(bookings);

  // E-mail o zmene stavu (ak sa stav skutočne zmenil)
  if (oldStatus !== status && smtpReady) {
    sendStatusChangeEmails(bookings[idx], oldStatus, status).catch(err => {
      console.error('❌ Chyba pri odosielaní e-mailu o zmene stavu:', err);
    });
  }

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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 C4R Autoservis server beží na porte ${PORT}`);
});
<<<<<<< HEAD

// Udržuj proces nažive pre Render free tier (predchádza idle killu)
setInterval(() => {}, 1000 * 60 * 14); // 14 minút
=======
>>>>>>> 5e209bb3849051a5114b05e71c63867dce41531e
