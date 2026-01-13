# Facebook Leads Daily Roundup

A Cloudflare Worker that automatically fetches leads from Facebook Instant Forms and sends branded daily email reports.

## Live URLs

| URL | Description |
|-----|-------------|
| **https://leads.feistyagency.com/boxdivvy** | Box Divvy leads dashboard |
| https://leads.feistyagency.com | Dashboard home |
| https://leads.feistyagency.com/health | Health check |

## Features

### Public Dashboard
- **Password-protected sensitive data**: Names, phones, and emails are blurred until password is entered
- **Password**: `divvy` (unlocks for the session)
- **Last 24 Hours**: Shows leads from the past day
- **Last 7 Days**: Shows older leads from the past week
- **Live refresh**: Data is fetched fresh from Facebook on each visit

### Email Settings
- **Editable recipients**: Add/remove email addresses directly from the dashboard
- **Persistent storage**: Recipients are saved to Cloudflare KV and used for daily emails
- **Send Report Now**: Manually trigger an email report at any time

### Daily Email Reports
- **Scheduled**: Runs daily at 1pm AEDT (2am UTC)
- **Branded**: Box Divvy logo and styling
- **Footer**: Subtle "Powered by FEISTY Agency" branding

## Configuration

### Environment Secrets

Set these using `wrangler secret put`:

```bash
# Facebook access token with leads_retrieval permission
wrangler secret put FB_ACCESS_TOKEN

# Brevo API key for sending emails
wrangler secret put BREVO_API_KEY

# Optional: Secret key for manual trigger endpoint
wrangler secret put TRIGGER_SECRET
```

### Adding More Clients

Edit `src/clients.js` to add new clients:

```javascript
export const CLIENTS = {
  boxdivvy: {
    // existing config...
  },
  newclient: {
    name: 'New Client',
    formId: 'FACEBOOK_FORM_ID',
    recipients: ['default@email.com'],
    branding: {
      primaryColor: '#1a1a1a',
      accentColor: '#f5a623',
      tagline: 'Client Tagline'
    }
  }
};
```

## API Endpoints

### Health Check
```
GET /health
```

### Manual Trigger (requires auth)
```
GET /trigger
Authorization: Bearer YOUR_TRIGGER_SECRET
```

### Get Recipients
```
GET /api/recipients/:clientId
```

### Save Recipients
```
POST /api/recipients/:clientId
Content-Type: application/json

{"recipients": ["email1@example.com", "email2@example.com"]}
```

### Send Report Now
```
POST /api/send/:clientId
Content-Type: application/json

{"recipients": ["email1@example.com"]}
```

### Email Preview
```
GET /preview?client=boxdivvy
```

## Deployment

```bash
# Install dependencies
pnpm install

# Set environment variables
export CLOUDFLARE_API_TOKEN=your_token

# Deploy
pnpm exec wrangler deploy

# Set secrets
pnpm exec wrangler secret put FB_ACCESS_TOKEN
pnpm exec wrangler secret put BREVO_API_KEY
pnpm exec wrangler secret put TRIGGER_SECRET
```

## Project Structure

```
fb-leads-worker/
├── src/
│   ├── index.js              # Main worker entry point
│   ├── clients.js            # Client configuration
│   ├── facebook.js           # Facebook API integration
│   ├── email.js              # Brevo email sending
│   ├── email-template.js     # Email HTML template
│   ├── dashboard-template.js # Dashboard HTML template
│   └── logo-data.js          # Base64 encoded logos
├── wrangler.toml             # Cloudflare Worker config
├── package.json
└── README.md
```

## Security

- **Password protection**: Sensitive lead data is blurred until password is entered
- **Session-based unlock**: Password unlocks data for the browser session only
- **API authentication**: Manual trigger endpoint requires Bearer token
- **KV storage**: Recipients are stored securely in Cloudflare KV

## Branding

- **Primary client branding**: Box Divvy logo and colors in main content
- **Agency footer**: Subtle "Powered by FEISTY Agency" in footer
- **Customizable per client**: Each client can have their own branding

---

Built with ❤️ by [FEISTY Agency](https://feistyagency.com)
