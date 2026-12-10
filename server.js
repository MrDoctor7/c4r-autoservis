const express = require('express');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Statické súbory z outputs/
app.use(express.static(path.join(__dirname, 'outputs')));

// Brevo (Sendinblue) API odosielateľ – odosiela z overeného emailu marcelko010802@gmail.com
const BREVO_API_KEY = process.env.BREVO_API_KEY;
const BREVO_FROM_EMAIL = process.env.BREVO_FROM_EMAIL || 'marcelko010802@gmail.com';
const BREVO_FROM_NAME = process.env.BREVO_FROM_NAME || 'C4R Autoservis';
const SHOP_EMAIL = process.env.SHOP_EMAIL || 'marcelko010802@gmail.com';

async function sendBrevoEmail({ to, subject, text }) {
  if (!BREVO_API_KEY) {
    throw new Error('BREVO_API_KEY nie je nastavený v premenných prostredia');
  }
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': BREVO_API_KEY,
      'Content-Type': 'application/json',
      'accept': 'application/json'
    },
    body: JSON.stringify({
      sender: {
        name: BREVO_FROM_NAME,
        email: BREVO_FROM_EMAIL
      },
      to: [{ email: to }],
      subject,
      textContent: text
    })
  });
  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Brevo API chyba ${response.status}: ${errorBody}`);
  }
  return response.json();
}

// API: Odoslanie rezervačnej požiadavky
app.post('/api/reservation', async (req, res) => {
  const { name, email, phone, service, details, gdpr } = req.body;

  if (!name || !email || !phone || !service || !gdpr) {
    return res.status(400).json({ error: 'Vyplňte všetky povinné polia a potvrďte GDPR.' });
  }

  console.log('--- NOVÁ POŽIADANKA O REZERVÁCIU ---');
  console.log(`Meno: ${name}`);
  console.log(`Email: ${email}`);
  console.log(`Telefón: ${phone}`);
  console.log(`Služba: ${service}`);
  console.log(`Detaily: ${details || 'nevyplnené'}`);
  console.log('-----------------------------------');

  const customerEmail = `
Dobrý deň, ${name},

ďakujeme za vašu rezervačnú požiadavku.

Súhrn:
Meno: ${name}
Email: ${email}
Telefón: ${phone}
Služba: ${service}
Detaily: ${details || 'nevyplnené'}

Naš tím Vás bude v najbližšom čase kontaktovať e-mailom alebo telefonicky s návrhom termínu a cenovou ponukou.

S úctou,
C4R Autoservis, Košice-Šaca
`;

  const shopEmailText = `
Nová rezervačná požiadavka cez web:
---------------------------
Meno: ${name}
Email: ${email}
Telefón: ${phone}
Služba: ${service}
Detaily: ${details || 'nevyplnené'}
GDPR potvrdené: Áno

Kontaktujte zákazníka a dohodnite termín.
`;

  let emailError = null;

  try {
    // E-mail zákazníkovi – potvrdenie prijatia
    await sendBrevoEmail({
      to: email,
      subject: 'Potvrdenie prijatia rezervačnej požiadavky – C4R Autoservis',
      text: customerEmail
    });

    // E-mail autoservisu – notifikácia o novej požiadavke
    await sendBrevoEmail({
      to: SHOP_EMAIL,
      subject: `🔔 Nová rezervačná požiadavka – ${name} (${service})`,
      text: shopEmailText
    });

    console.log('✅ E-maily pre požiadavku odoslané');
  } catch (err) {
    console.error('❌ Chyba pri odosielaní e-mailov:', err.message);
    emailError = err.message;
  }

  if (emailError) {
    // Požiadavka bola prijatá, ale e-mail neodoslaný – vrátime úspech s upozornením
    return res.json({
      success: true,
      message: 'Požiadavka bola prijatá, ale e-mailové oznámenie sa nepodarilo odoslať. Skontrolujte nastavenie RESEND_API_KEY.',
      emailError
    });
  }

  res.json({ success: true, message: 'Požiadavka bola odoslaná. Budeme Vás kontaktovať.' });
});

// Health check
app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 C4R Autoservis server beží na porte ${PORT}`);
});

// Udržuj proces nažive pre Render free tier
setInterval(() => {}, 1000 * 60 * 14); // 14 minút