/**
 * Dashboard Template Module
 * 
 * Generates a public leads dashboard with:
 * - Password-protected sensitive data (blurred until password entered)
 * - Editable recipient list
 * - Manual resend report button
 */

import { AGENCY_BRANDING } from './clients.js';

/**
 * Format relative time
 * @param {string} isoDate - ISO date string
 * @returns {string} Relative time string
 */
function formatRelativeTime(isoDate) {
  const date = new Date(isoDate);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

/**
 * Format a lead's created time for display
 * @param {string} isoDate - ISO date string
 * @returns {string} Formatted date and time
 */
function formatLeadTime(isoDate) {
  const date = new Date(isoDate);
  return date.toLocaleString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Australia/Sydney',
    timeZoneName: 'short'
  });
}

/**
 * Blur sensitive data (show first few chars, blur rest)
 * @param {string} value - The value to blur
 * @param {string} type - Type of data (email, phone, name)
 * @returns {Object} Object with blurred and full values
 */
function blurSensitiveData(value, type) {
  if (!value) return { blurred: 'Not provided', full: 'Not provided' };
  
  if (type === 'email') {
    const [local, domain] = value.split('@');
    if (local && domain) {
      const blurred = local.substring(0, 2) + '•••@' + domain.substring(0, 2) + '•••';
      return { blurred, full: value };
    }
  } else if (type === 'phone') {
    const blurred = value.substring(0, 4) + '••••' + value.slice(-2);
    return { blurred, full: value };
  } else if (type === 'name') {
    // Blur last name (everything after first space)
    const parts = value.split(' ');
    if (parts.length > 1) {
      const firstName = parts[0];
      const blurred = firstName + ' ' + parts.slice(1).map(p => p[0] + '•••').join(' ');
      return { blurred, full: value };
    }
  }
  
  return { blurred: value, full: value };
}

/**
 * Check if a field is sensitive
 * @param {string} fieldName - Name of the field
 * @returns {string|null} Type of sensitive data or null
 */
function getSensitiveType(fieldName) {
  const lower = fieldName.toLowerCase();
  if (lower.includes('email')) return 'email';
  if (lower.includes('phone') || lower.includes('mobile') || lower.includes('number')) return 'phone';
  if (lower.includes('name') && !lower.includes('first')) return 'name';
  if (lower.includes('full name')) return 'name';
  return null;
}

/**
 * Generate a lead card
 * @param {Object} lead - Parsed lead object
 * @param {number} index - Lead index
 * @param {Object} branding - Client branding
 * @returns {string} HTML string for the lead card
 */
function generateLeadCard(lead, index, branding) {
  const fields = Object.entries(lead.fields);
  const relativeTime = formatRelativeTime(lead.createdTime);
  
  const fieldsHTML = fields.map(([name, value]) => {
    const sensitiveType = getSensitiveType(name);
    const { blurred, full } = sensitiveType 
      ? blurSensitiveData(value, sensitiveType)
      : { blurred: value || 'Not provided', full: value || 'Not provided' };
    
    const isSensitive = sensitiveType !== null;
    
    return `
      <div class="field">
        <div class="field-label">${name}</div>
        <div class="field-value ${isSensitive ? 'sensitive' : ''}" 
             ${isSensitive ? `data-blurred="${blurred}" data-full="${full}" onclick="handleSensitiveClick(this)"` : ''}>
          ${isSensitive ? blurred : (value || '<span class="not-provided">Not provided</span>')}
        </div>
      </div>
    `;
  }).join('');
  
  return `
    <div class="lead-card">
      <div class="lead-header">
        <span class="lead-badge" style="background: linear-gradient(135deg, ${branding.accentColor}, #e09000);">Lead #${index + 1}</span>
        <span class="lead-time">${relativeTime}</span>
      </div>
      <div class="lead-body">
        ${fieldsHTML}
      </div>
    </div>
  `;
}

/**
 * Generate the complete dashboard HTML
 * @param {Object} client - Client configuration
 * @param {Array} leads24h - Leads from last 24 hours
 * @param {Array} leads7d - Leads from last 7 days (excluding 24h)
 * @param {string} baseUrl - Base URL for assets
 * @returns {string} Complete HTML dashboard
 */
export function generateDashboardHTML(client, leads24h, leads7d, baseUrl = 'https://leads.feistyagency.com') {
  const { branding } = client;
  const now = new Date();
  const lastUpdated = now.toLocaleString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Australia/Sydney'
  });
  
  const clientLogoUrl = `${baseUrl}/assets/boxdivvy-logo.jpg`;
  const feistyLogoUrl = `${baseUrl}/assets/feisty-logo.svg`;
  
  const leads24hHTML = leads24h.length > 0
    ? leads24h.map((lead, i) => generateLeadCard(lead, i, branding)).join('')
    : '<div class="no-leads">No leads in the last 24 hours</div>';
    
  const leads7dHTML = leads7d.length > 0
    ? leads7d.map((lead, i) => generateLeadCard(lead, i + leads24h.length, branding)).join('')
    : '<div class="no-leads">No additional leads in the last 7 days</div>';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${client.name} - Leads Dashboard</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #e8e8e8 0%, #d4d4d4 100%);
      min-height: 100vh;
      color: #1a1a1a;
      -webkit-font-smoothing: antialiased;
    }
    
    .container {
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
    }
    
    /* Header */
    .header {
      background: linear-gradient(145deg, #ffffff, #f5f5f5);
      border-radius: 24px;
      padding: 40px;
      text-align: center;
      box-shadow: 20px 20px 40px rgba(0, 0, 0, 0.1), -20px -20px 40px rgba(255, 255, 255, 0.9);
      margin-bottom: 24px;
    }
    
    .logo {
      max-width: 180px;
      height: auto;
      margin-bottom: 16px;
    }
    
    .last-updated {
      font-size: 12px;
      color: #888;
      margin-bottom: 16px;
    }
    
    .header-actions {
      display: flex;
      gap: 12px;
      justify-content: center;
      flex-wrap: wrap;
      margin-top: 16px;
    }
    
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 12px 24px;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.2s ease;
    }
    
    .btn-primary {
      background: linear-gradient(135deg, ${branding.accentColor}, #e09000);
      color: white;
    }
    
    .btn-primary:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 20px rgba(245, 166, 35, 0.3);
    }
    
    .btn-secondary {
      background: linear-gradient(145deg, #f0f0f0, #e0e0e0);
      color: #333;
    }
    
    .btn-secondary:hover {
      background: linear-gradient(145deg, #e0e0e0, #d0d0d0);
    }
    
    .btn-unlock {
      background: linear-gradient(145deg, #1a1a1a, #2d2d2d);
      color: white;
    }
    
    .btn-unlock:hover {
      background: linear-gradient(145deg, #2d2d2d, #3d3d3d);
    }
    
    .btn-unlock.unlocked {
      background: linear-gradient(135deg, #22c55e, #16a34a);
    }
    
    /* Stats */
    .stats {
      display: flex;
      gap: 16px;
      justify-content: center;
      margin-top: 24px;
    }
    
    .stat-box {
      padding: 16px 32px;
      background: linear-gradient(145deg, #1a1a1a, #2d2d2d);
      border-radius: 12px;
      text-align: center;
    }
    
    .stat-number {
      font-size: 36px;
      font-weight: 800;
      background: linear-gradient(135deg, ${branding.accentColor}, #e09000);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
    
    .stat-label {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.6);
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-top: 4px;
    }
    
    /* Section */
    .section {
      margin-bottom: 32px;
    }
    
    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
    }
    
    .section-title {
      font-size: 18px;
      font-weight: 700;
      color: #1a1a1a;
    }
    
    .section-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      background: linear-gradient(135deg, ${branding.accentColor}, #e09000);
      color: white;
      font-size: 12px;
      font-weight: 700;
      border-radius: 50%;
    }
    
    /* Lead Card */
    .lead-card {
      background: linear-gradient(145deg, #ffffff, #fafafa);
      border-radius: 16px;
      border: 1px solid #e5e5e5;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
      margin-bottom: 16px;
      overflow: hidden;
    }
    
    .lead-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      background: linear-gradient(145deg, #fafafa, #f0f0f0);
      border-bottom: 1px solid #e5e5e5;
    }
    
    .lead-badge {
      display: inline-block;
      padding: 6px 14px;
      color: white;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.5px;
      border-radius: 20px;
      text-transform: uppercase;
    }
    
    .lead-time {
      font-size: 12px;
      color: #888;
      font-weight: 500;
    }
    
    .lead-body {
      padding: 20px;
    }
    
    .field {
      display: flex;
      padding: 12px 0;
      border-bottom: 1px solid #f0f0f0;
    }
    
    .field:last-child {
      border-bottom: none;
    }
    
    .field-label {
      width: 160px;
      flex-shrink: 0;
      font-size: 11px;
      font-weight: 600;
      color: #888;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    
    .field-value {
      flex: 1;
      font-size: 15px;
      font-weight: 500;
      color: #1a1a1a;
    }
    
    .field-value.sensitive {
      filter: blur(5px);
      transition: all 0.3s ease;
      cursor: pointer;
      position: relative;
    }
    
    .field-value.sensitive::after {
      content: '🔓 Click to unlock';
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: rgba(255, 255, 255, 0.95);
      color: #1a1a1a;
      padding: 4px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      opacity: 0;
      transition: opacity 0.2s ease;
      pointer-events: none;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    }
    
    .field-value.sensitive:hover::after {
      opacity: 1;
    }
    
    .field-value.sensitive:hover {
      filter: blur(3px);
    }
    
    body.unlocked .field-value.sensitive {
      filter: none;
      cursor: default;
    }
    
    body.unlocked .field-value.sensitive::after {
      display: none;
    }
    
    .not-provided {
      color: #ccc;
    }
    
    .no-leads {
      padding: 40px;
      text-align: center;
      background: #fafafa;
      border-radius: 12px;
      color: #888;
      font-size: 15px;
    }
    
    /* Recipients Panel */
    .recipients-panel {
      background: linear-gradient(145deg, #ffffff, #f5f5f5);
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
      display: none;
    }
    
    .recipients-panel.visible {
      display: block;
    }
    
    .recipients-title {
      font-size: 16px;
      font-weight: 700;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .recipients-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 16px;
    }
    
    .recipient-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    
    .recipient-input {
      flex: 1;
      padding: 12px 16px;
      border: 1px solid #e0e0e0;
      border-radius: 8px;
      font-size: 14px;
      font-family: inherit;
    }
    
    .recipient-input:focus {
      outline: none;
      border-color: ${branding.accentColor};
      box-shadow: 0 0 0 3px rgba(245, 166, 35, 0.1);
    }
    
    .btn-remove {
      width: 40px;
      height: 40px;
      border-radius: 8px;
      background: #fee2e2;
      color: #dc2626;
      border: none;
      cursor: pointer;
      font-size: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    
    .btn-remove:hover {
      background: #fecaca;
    }
    
    .recipients-actions {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    
    .btn-add {
      background: #f0f0f0;
      color: #333;
      padding: 10px 16px;
      border-radius: 8px;
      border: 1px dashed #ccc;
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
    }
    
    .btn-add:hover {
      background: #e8e8e8;
    }
    
    .status-message {
      padding: 12px 16px;
      border-radius: 8px;
      margin-top: 16px;
      font-size: 14px;
      display: none;
    }
    
    .status-message.success {
      background: #dcfce7;
      color: #166534;
      display: block;
    }
    
    .status-message.error {
      background: #fee2e2;
      color: #dc2626;
      display: block;
    }
    
    .status-message.loading {
      background: #fef3c7;
      color: #92400e;
      display: block;
    }
    
    /* Password Modal */
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    
    .modal-overlay.visible {
      display: flex;
    }
    
    .modal {
      background: white;
      border-radius: 16px;
      padding: 32px;
      max-width: 400px;
      width: 90%;
      text-align: center;
    }
    
    .modal-title {
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 8px;
    }
    
    .modal-subtitle {
      font-size: 14px;
      color: #666;
      margin-bottom: 24px;
    }
    
    .password-input {
      width: 100%;
      padding: 16px;
      border: 2px solid #e0e0e0;
      border-radius: 12px;
      font-size: 16px;
      text-align: center;
      letter-spacing: 4px;
      margin-bottom: 16px;
    }
    
    .password-input:focus {
      outline: none;
      border-color: ${branding.accentColor};
    }
    
    .password-error {
      color: #dc2626;
      font-size: 14px;
      margin-bottom: 16px;
      display: none;
    }
    
    .password-error.visible {
      display: block;
    }
    
    /* Footer */
    .footer {
      text-align: center;
      padding: 40px 20px;
      color: #888;
    }
    
    .footer-powered {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 2px;
      margin-bottom: 12px;
    }
    
    .footer-logo {
      height: 20px;
      opacity: 0.7;
    }
    
    .footer-tagline {
      font-size: 12px;
      color: #999;
      margin-top: 8px;
    }
    
    @media (max-width: 600px) {
      .container {
        padding: 20px 16px;
      }
      
      .header {
        padding: 24px;
      }
      
      .stats {
        flex-direction: column;
      }
      
      .field {
        flex-direction: column;
        gap: 4px;
      }
      
      .field-label {
        width: 100%;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <img src="${clientLogoUrl}" alt="${client.name}" class="logo">
      <div class="last-updated">Last updated: ${lastUpdated}</div>
      
      <div class="header-actions">
        <button class="btn btn-secondary" onclick="location.reload()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
          </svg>
          Refresh
        </button>
        
        <button class="btn btn-primary" onclick="toggleRecipients()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
            <polyline points="22,6 12,13 2,6"/>
          </svg>
          Email Settings
        </button>
      </div>
      
      <div class="stats">
        <div class="stat-box">
          <div class="stat-number">${leads24h.length}</div>
          <div class="stat-label">Last 24 Hours</div>
        </div>
        <div class="stat-box">
          <div class="stat-number">${leads24h.length + leads7d.length}</div>
          <div class="stat-label">Last 7 Days</div>
        </div>
      </div>
    </div>
    
    <!-- Recipients Panel -->
    <div class="recipients-panel" id="recipientsPanel">
      <div class="recipients-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
          <polyline points="22,6 12,13 2,6"/>
        </svg>
        Daily Report Recipients
      </div>
      <div class="recipients-list" id="recipientsList">
        ${client.recipients.map((email, i) => `
          <div class="recipient-row">
            <input type="email" class="recipient-input" value="${email}" placeholder="email@example.com">
            <button class="btn-remove" onclick="removeRecipient(this)" ${client.recipients.length === 1 ? 'disabled style="opacity:0.5"' : ''}>×</button>
          </div>
        `).join('')}
      </div>
      <div class="recipients-actions">
        <button class="btn-add" onclick="addRecipient()">+ Add Recipient</button>
        <button class="btn btn-secondary" onclick="saveRecipients()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/>
            <polyline points="17,21 17,13 7,13 7,21"/>
            <polyline points="7,3 7,8 15,8"/>
          </svg>
          Save Recipients
        </button>
        <button class="btn btn-primary" onclick="resendReport()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="22" y1="2" x2="11" y2="13"/>
            <polygon points="22,2 15,22 11,13 2,9 22,2"/>
          </svg>
          Send Report Now
        </button>
      </div>
      <div class="status-message" id="statusMessage"></div>
    </div>
    
    <!-- Last 24 Hours -->
    <div class="section">
      <div class="section-header">
        <h2 class="section-title">Last 24 Hours</h2>
        <span class="section-count">${leads24h.length}</span>
      </div>
      ${leads24hHTML}
    </div>
    
    <!-- Previous 7 Days -->
    <div class="section">
      <div class="section-header">
        <h2 class="section-title">Previous 7 Days</h2>
        <span class="section-count">${leads7d.length}</span>
      </div>
      ${leads7dHTML}
    </div>
    
    <!-- Footer -->
    <div class="footer">
      <div class="footer-powered">Powered by</div>
      <a href="${AGENCY_BRANDING.website}" target="_blank">
        <img src="${feistyLogoUrl}" alt="${AGENCY_BRANDING.name}" class="footer-logo">
      </a>
      <div class="footer-tagline">${AGENCY_BRANDING.tagline}</div>
    </div>
  </div>
  
  <!-- Password Modal -->
  <div class="modal-overlay" id="passwordModal">
    <div class="modal">
      <div class="modal-title">🔐 Unlock Sensitive Data</div>
      <div class="modal-subtitle">Enter the password to view full contact details</div>
      <input type="password" class="password-input" id="passwordInput" placeholder="••••••" autocomplete="off">
      <div class="password-error" id="passwordError">Incorrect password. Please try again.</div>
      <div style="display: flex; gap: 12px; justify-content: center;">
        <button class="btn btn-secondary" onclick="hidePasswordModal()">Cancel</button>
        <button class="btn btn-primary" onclick="checkPassword()">Unlock</button>
      </div>
    </div>
  </div>
  
  <script>
    const CLIENT_ID = '${client.id || 'boxdivvy'}';
    const CORRECT_PASSWORD = 'divvy';
    let isUnlocked = false;
    
    // Check if already unlocked (session storage)
    if (sessionStorage.getItem('leads_unlocked_' + CLIENT_ID) === 'true') {
      unlockData();
    }
    
    function showPasswordModal() {
      if (isUnlocked) return;
      document.getElementById('passwordModal').classList.add('visible');
      document.getElementById('passwordInput').focus();
    }
    
    function handleSensitiveClick(el) {
      if (!isUnlocked) {
        showPasswordModal();
      }
    }
    
    function hidePasswordModal() {
      document.getElementById('passwordModal').classList.remove('visible');
      document.getElementById('passwordInput').value = '';
      document.getElementById('passwordError').classList.remove('visible');
    }
    
    function checkPassword() {
      const input = document.getElementById('passwordInput').value;
      if (input.toLowerCase() === CORRECT_PASSWORD) {
        unlockData();
        hidePasswordModal();
        sessionStorage.setItem('leads_unlocked_' + CLIENT_ID, 'true');
      } else {
        document.getElementById('passwordError').classList.add('visible');
        document.getElementById('passwordInput').value = '';
        document.getElementById('passwordInput').focus();
      }
    }
    
    function unlockData() {
      isUnlocked = true;
      document.body.classList.add('unlocked');
      
      // Reveal all sensitive data
      document.querySelectorAll('.field-value.sensitive').forEach(el => {
        el.textContent = el.dataset.full;
      });
    }
    
    function lockData() {
      isUnlocked = false;
      document.body.classList.remove('unlocked');
      sessionStorage.removeItem('leads_unlocked_' + CLIENT_ID);
      
      // Blur all sensitive data
      document.querySelectorAll('.field-value.sensitive').forEach(el => {
        el.textContent = el.dataset.blurred;
      });
    }
    
    // Handle Enter key in password input
    document.getElementById('passwordInput').addEventListener('keypress', function(e) {
      if (e.key === 'Enter') {
        checkPassword();
      }
    });
    
    function toggleRecipients() {
      const panel = document.getElementById('recipientsPanel');
      panel.classList.toggle('visible');
    }
    
    function addRecipient() {
      const list = document.getElementById('recipientsList');
      const row = document.createElement('div');
      row.className = 'recipient-row';
      row.innerHTML = \`
        <input type="email" class="recipient-input" placeholder="email@example.com">
        <button class="btn-remove" onclick="removeRecipient(this)">×</button>
      \`;
      list.appendChild(row);
      row.querySelector('input').focus();
      updateRemoveButtons();
    }
    
    function removeRecipient(btn) {
      const row = btn.parentElement;
      row.remove();
      updateRemoveButtons();
    }
    
    function updateRemoveButtons() {
      const rows = document.querySelectorAll('.recipient-row');
      rows.forEach(row => {
        const btn = row.querySelector('.btn-remove');
        if (rows.length === 1) {
          btn.disabled = true;
          btn.style.opacity = '0.5';
        } else {
          btn.disabled = false;
          btn.style.opacity = '1';
        }
      });
    }
    
    function getRecipients() {
      const inputs = document.querySelectorAll('.recipient-input');
      return Array.from(inputs)
        .map(input => input.value.trim())
        .filter(email => email && email.includes('@'));
    }
    
    function showStatus(message, type) {
      const el = document.getElementById('statusMessage');
      el.textContent = message;
      el.className = 'status-message ' + type;
    }
    
    async function saveRecipients() {
      const recipients = getRecipients();
      if (recipients.length === 0) {
        showStatus('Please enter at least one valid email address.', 'error');
        return;
      }
      
      showStatus('Saving recipients...', 'loading');
      
      try {
        const response = await fetch('/api/recipients/' + CLIENT_ID, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipients })
        });
        
        const data = await response.json();
        
        if (data.success) {
          showStatus('Recipients saved successfully! These will be used for daily reports.', 'success');
        } else {
          showStatus('Failed to save: ' + (data.error || 'Unknown error'), 'error');
        }
      } catch (error) {
        showStatus('Failed to save recipients. Please try again.', 'error');
      }
    }
    
    async function resendReport() {
      const recipients = getRecipients();
      if (recipients.length === 0) {
        showStatus('Please enter at least one valid email address.', 'error');
        return;
      }
      
      showStatus('Sending report...', 'loading');
      
      try {
        const response = await fetch('/api/send/' + CLIENT_ID, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipients })
        });
        
        const data = await response.json();
        
        if (data.success) {
          showStatus('Report sent successfully to ' + recipients.length + ' recipient(s)!', 'success');
        } else {
          showStatus('Failed to send: ' + (data.error || 'Unknown error'), 'error');
        }
      } catch (error) {
        showStatus('Failed to send report. Please try again.', 'error');
      }
    }
  </script>
</body>
</html>
  `.trim();
}
