# 🎂 BirthdayKeeper

A modern, full-featured birthday reminder web app built with React + Vite.

## ✨ Features

- 🔐 **Login / Sign Up** — per-user accounts with session persistence
- 🤖 **AI Assistant** — gift ideas, birthday wishes & card messages (Claude API)
- 🎂 **Birthday Cards** — 5 card templates with print support
- 🔔 **Notification Center** — live badge, milestone & today's alerts
- 📊 **Analytics** — monthly chart, relationship breakdown, spending summary
- 💰 **Spending Tracker** — log gifts & amounts per person
- 📝 **Notes & Journal** — timestamped notes per person (relationship journal)
- 📥 **Import** — CSV or JSON bulk import with duplicate detection
- 📤 **Export** — CSV, JSON, and Google Calendar (.ics)
- 🌙 **Dark Mode** — full dark theme persisted to localStorage
- ❤️ **Favorites** — pin important people, dedicated Favs tab
- 👥 **Groups & Tags** — Work Team, School Friends, etc.
- 🎨 **Emoji Avatars** — custom emoji per person
- ⭐ **Milestone Alerts** — turning 18, 30, 50, etc.
- 💚 **WhatsApp + SMS + Email** notification options

## 🚀 Getting Started

### Requirements
- Node.js 18+

### Install & Run

```bash
npm install
npm run dev
# Open http://localhost:5173
```

### Build for Production

```bash
npm run build
npm run preview
```

## 📁 Project Structure

```
birthday-keeper/
├── public/
│   └── index.html
├── src/
│   ├── App.jsx       ← All components & logic
│   └── main.jsx      ← React entry point
├── package.json
├── vite.config.js
└── README.md
```

## 🔑 Using AI Features in Production

Add your Anthropic API key to `.env`:

```env
VITE_ANTHROPIC_API_KEY=sk-ant-your-key-here
```

Then update the `callAI` function in `src/App.jsx`:

```js
headers: {
  "Content-Type": "application/json",
  "x-api-key": import.meta.env.VITE_ANTHROPIC_API_KEY,
  "anthropic-version": "2023-06-01",
},
```

## 🔔 Notification Architecture & Channels

BirthdayKeeper uses a **Clean, Reliable 2-Tier Notification System** designed to eliminate DLT restrictions, trial limitations, and confusing API errors:

### 1. ⭐ Automated Daily Reminders (Zero-Touch Cron Jobs)
Every morning at `8:00 AM` (or whenever you click **`⚡ Check & Send Reminders Now`** in the Notification Center), the server checks for due birthdays and automatically sends alerts via:
- **📧 Email (`Nodemailer SMTP`)**:
  Sends personalized reminder emails directly to the contact and to your owner inbox (`EMAIL_USER`).
  ```env
  EMAIL_USER=yourgmail@gmail.com
  EMAIL_PASS=your_google_app_password
  ```
- **✈️ Telegram Push Alerts (100% Free & Unlimited)**:
  Sends instant mobile push notifications to your Telegram app via `@Birthdaykeeper_bot`.
  ```env
  TELEGRAM_BOT_TOKEN=your_bot_token
  TELEGRAM_CHAT_ID=your_telegram_chat_id
  ```

### 2. ⭐ Instant Direct Click-to-Chat (100% Guaranteed & Free)
For **WhatsApp** and **SMS**, BirthdayKeeper avoids unreliable third-party APIs and sandbox join codes by providing **Direct Instant Action Buttons** right inside the app:
- **`👉 Open WhatsApp Web / App ↗`**: Opens `wa.me/PHONE` directly on your phone or PC with the exact birthday wish pre-filled automatically!
- **`👉 Open SMS App ↗`**: Opens your phone's SMS messaging app with the contact and message pre-filled.
- Just tap **Send**! It works 100% reliably for any phone number worldwide with zero API keys required.

---

## 📄 CSV Import Format

```
Name, Birthday (YYYY-MM-DD), Relation, Email, Phone, Groups, Fav, Note
"Sarah Johnson","1995-03-15","Friend","sarah@email.com","","School Friends","No","Loves coffee"
```

---

Built with React 18 + Vite 5 + Claude AI + Multi-Provider Notifications
