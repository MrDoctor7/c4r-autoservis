const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from outputs folder
app.use(express.static(path.join(__dirname, 'outputs')));

// Nodemailer transporter - konfigurácia cez environment premenné
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: false, // true pre 465, false pre 587
  auth: {
    user: process.env.SMTP_USER || 'placeholder@example.com',
    pass: process.env.SMTP_PASS || 'placeholder-password'
  }
});

// Overenie SMTP pri štarte
transporter.verify()
  .then(() => console.log('✅ SMTP pripojenie OK'))
  .catch(err => console.warn('⚠️ SMTP overenie zlyhalo:', err.message));

// API Endpoint for handling reservations
app.post('/api/book', async (req, res) => {
  const booking = req.body;

  console.log('--- NOVÁ REZERVÁCIA PRIJATÁ ---');
  console.log(`Kód: ${booking.code}`);
  console.log(`Zákazník: ${booking.customerName} (${booking.customerPhone}, ${booking.customerEmail})`);
  console.log(`Vozidlo: ${booking.car}`);
  console.log(`Služba ID: ${booking.serviceId}`);
  console.log(`Termín: ${new Date(booking.start).toLocaleString('sk-SK')}`);
  console.log(`Poznámka: ${booking.note || 'Žiadna'}`);
  console.log('--------------------------------');

  try {
    // 1. E-mail zákazníkovi (potvrdenie)
    await transporter.sendMail({
      from: `"C4R Autoservis" <${process.env.SMTP_USER}>`,
      to: booking.customerEmail,
      subject: `Potvrdenie rezervácie ${booking.code} – C4R Autoservis`,
      text: `
Ďakujeme za rezerváciu, ${booking.customerName}.

Vaša rezervácia bola prijatá:
---------------------------
Kód rezervácie: ${booking.code}
Služba: ${booking.serviceName || 'Vybraná služba'}
Termín: ${new Date(booking.start).toLocaleString('sk-SK')}
Vozidlo: ${booking.car}
Poznámka: ${booking.note || 'Žiadna'}

V prípade zmeny termínu nás prosím kontaktujte telefónne.

S úctou,
C4R Autoservis, Košice-Šaca
      `.trim()
    });

    // 2. E-mail autoservisu (notifikácia)
    const shopEmail = process.env.SHOP_EMAIL || process.env.SMTP_USER;
    await transporter.sendMail({
      from: `"C4R Autoservis – Systém" <${process.env.SMTP_USER}>`,
      to: shopEmail,
      subject: `🔔 Nová rezervácia ${booking.code} – ${booking.customerName}`,
      text: `
Nová rezervácia cez web:
---------------------------
Kód: ${booking.code}
Zákazník: ${booking.customerName}
Telefón: ${booking.customerPhone}
E-mail: ${booking.customerEmail}
Vozidlo: ${booking.car}
Služba: ${booking.serviceName || booking.serviceId}
Termín: ${new Date(booking.start).toLocaleString('sk-SK')}
Poznámka: ${booking.note || 'Žiadna'}
Vytvorené: ${new Date().toLocaleString('sk-SK')}
      `.trim()
    });

    res.json({ success: true, code: booking.code, message: 'Rezervácia uložená, e-maily odoslané.' });

  } catch (err) {
    console.error('❌ Chyba pri odosielaní e-mailov:', err);
    // Aj pri chybe e-mailu vrátime úspech, aby sa neblokovala rezervácia
    res.json({ success: true, code: booking.code, message: 'Rezervácia uložená (e-mail sa nepodarilo odoslať).' });
  }
});

// Health check pre Render
app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`🚀 C4R Autoservis server beží na porte ${PORT}`);
});