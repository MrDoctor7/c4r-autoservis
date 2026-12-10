const express = require('express');
const path = require('path');
require('dotenv').config();
const nodemailer = require('nodemailer');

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

// Nodemailer transporter
const isSecure = process.env.SMTP_SECURE === 'true';
const smtpPort = parseInt(process.env.SMTP_PORT) || (isSecure ? 465 : 587);

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: smtpPort,
  secure: isSecure,
  auth: {
    user: process.env.SMTP_USER || 'placeholder@example.com',
    pass: process.env.SMTP_PASS || 'placeholder-password'
  }
});

let smtpReady = false;
transporter.verify()
  .then(() => { console.log('✅ SMTP pripojenie OK'); smtpReady = true; })
  .catch(err => console.warn('⚠️ SMTP overenie zlyhalo:', err.message));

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

  try {
    // E-mail zákazníkovi – potvrdenie prijatia
    await transporter.sendMail({
      from: `"C4R Autoservis" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Potvrdenie prijatia rezervačnej požiadavky – C4R Autoservis',
      text: `Dobrý deň, ${name},\n\nďakujeme za vašu rezervačnú požiadavku.\n\nSúhrn:\nMeno: ${name}\nEmail: ${email}\nTelefón: ${phone}\nSlužba: ${service}\nDetaily: ${details || 'nevyplnené'}\n\nNaš tím Vás bude v najbližšom čase kontaktovať e-mailom alebo telefonicky s návrhom termínu a cenovou ponukou.\n\nS úctou,\nC4R Autoservis, Košice-Šaca`
    });

    // E-mail autoservisu – notifikácia o novej požiadavke
    const shopEmail = process.env.SHOP_EMAIL || process.env.SMTP_USER;
    await transporter.sendMail({
      from: `"C4R Autoservis – Systém" <${process.env.SMTP_USER}>`,
      to: shopEmail,
      subject: `🔔 Nová rezervačná požiadavka – ${name} (${service})`,
      text: `Nová rezervačná požiadavka cez web:\n---------------------------\nMeno: ${name}\nEmail: ${email}\nTelefón: ${phone}\nSlužba: ${service}\nDetaily: ${details || 'nevyplnené'}\nGDPR potvrdené: Áno\n\nKontaktujte zákazníka a dohodnite termín.`
    });

    console.log('✅ E-maily pre požiadavku odoslané');
    res.json({ success: true, message: 'Požiadavka bola odoslaná. Budeme Vás kontaktovať.' });
  } catch (err) {
    console.error('❌ Chyba pri odosielaní e-mailov:', err);
    res.status(500).json({ error: 'Požiadavka bola prijatá, ale e-mail sa nepodarilo odoslať.' });
  }
});

// Health check
app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 C4R Autoservis server beží na porte ${PORT}`);
});

// Udržuj proces nažive pre Render free tier
setInterval(() => {}, 1000 * 60 * 14); // 14 minút