# SportsAlgo Website

Official website for **SportsAlgo** — 4K match coverage, automated highlights, and AI performance analytics for grassroots and competitive sport in Delhi NCR.

Built as an ultra-fast, static website with zero-backend overhead, direct WhatsApp booking/enquiry flows, and an interactive Google Maps ground picker.

---

## 🚀 Quick Start

### 1. Prerequisites
- Python 3.8+ (for page bundling)
- Modern web browser

### 2. Configure Environment
Copy the example environment configuration:
```bash
cp .env.example .env
```
Open `.env` and fill in your details:
```env
WHATSAPP_NUMBER=919205898007
GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
GOOGLE_MAPS_MAP_ID=
```

### 3. Build the Site
Generate `site/site-config.js` and compile all pages:
```bash
python tools/build.py
```

### 4. Run Locally
Open `site/index.html` directly in your browser, or serve it with Python:
```bash
python -m http.server 3000 --directory site
```
Visit `http://localhost:3000`.

---

## 📁 Project Structure

```text
├── .env                # Local secrets (never committed — ignored by git)
├── .env.example        # Environment variable template
├── .gitignore          # Git ignore rules
├── HANDOVER.md         # Detailed handover and launch checklist
├── vercel.json         # Vercel deployment configuration
├── source/             # Editable source pages (.dc.html)
│   ├── About.dc.html
│   ├── Book.dc.html    # Booking flow with ground picker & WhatsApp submit
│   ├── Contact.dc.html
│   ├── FAQ.dc.html
│   ├── Footer.dc.html
│   ├── LogoWall.dc.html
│   ├── Main.dc.html    # Home page
│   ├── Nav.dc.html
│   ├── Process.dc.html
│   └── Services.dc.html
├── site/               # Production build output (served to visitors)
│   ├── index.html
│   ├── site-config.js  # Generated config (loaded by browser)
│   ├── maps.js         # Google Maps Places & reverse geocoding runtime
│   ├── support.js      # Minimal component runtime
│   └── _blob/          # Static assets (logos, video previews)
└── tools/
    └── build.py        # Compiles source/ and .env into site/
```

---

## 🌐 Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, click **Add New → Project** and import your repository.
3. In **Settings → Environment Variables**, add:
   - `WHATSAPP_NUMBER`
   - `GOOGLE_MAPS_API_KEY`
   - `GOOGLE_MAPS_MAP_ID` (optional)
4. Deploy! The configured `vercel.json` will automatically run `python3 tools/build.py` and publish the `site` directory with clean routes.
