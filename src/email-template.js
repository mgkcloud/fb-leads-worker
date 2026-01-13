/**
 * Email Template Module
 * 
 * Generates branded HTML emails for leads reports.
 * Uses actual logo images hosted on the worker.
 */

import { AGENCY_BRANDING } from './clients.js';

/**
 * Format a date for display in email
 * @param {Date} date - Date object
 * @returns {string} Formatted date string
 */
function formatEmailDate(date) {
  return date.toLocaleDateString('en-AU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Australia/Sydney'
  });
}

/**
 * Format a lead's created time
 * @param {string} isoDate - ISO date string
 * @returns {string} Formatted date and time
 */
function formatLeadTime(isoDate) {
  const date = new Date(isoDate);
  return date.toLocaleString('en-AU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Australia/Sydney',
    timeZoneName: 'short'
  });
}

/**
 * Generate a lead row for the email
 * @param {Object} lead - Parsed lead object
 * @param {number} index - Lead index
 * @param {Object} branding - Client branding
 * @returns {string} HTML string for the lead
 */
function generateLeadRow(lead, index, branding) {
  const fields = Object.entries(lead.fields);
  
  return `
    <tr>
      <td style="padding: 0 0 24px 0;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background: linear-gradient(145deg, #ffffff, #fafafa); border-radius: 12px; border: 1px solid #e5e5e5; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);">
          <tr>
            <td style="padding: 16px 20px; background: linear-gradient(145deg, #fafafa, #f0f0f0); border-radius: 12px 12px 0 0; border-bottom: 1px solid #e5e5e5;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="display: inline-block; padding: 6px 14px; background: linear-gradient(135deg, ${branding.accentColor}, #e09000); color: white; font-size: 11px; font-weight: 700; letter-spacing: 0.5px; border-radius: 20px; text-transform: uppercase;">Lead #${index + 1}</span>
                  </td>
                  <td align="right" style="font-size: 12px; color: #888; font-weight: 500;">
                    ${formatLeadTime(lead.createdTime)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                ${fields.map(([name, value]) => `
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f0f0f0; width: 140px; font-size: 11px; font-weight: 600; color: #888; text-transform: uppercase; letter-spacing: 0.5px; vertical-align: top;">
                      ${name}
                    </td>
                    <td style="padding: 10px 0 10px 16px; border-bottom: 1px solid #f0f0f0; font-size: 15px; font-weight: 500; color: #1a1a1a;">
                      ${value || '<span style="color: #ccc;">Not provided</span>'}
                    </td>
                  </tr>
                `).join('')}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
}

/**
 * Generate the complete HTML email
 * @param {Object} client - Client configuration
 * @param {Array} leads - Array of parsed leads
 * @param {Date} reportDate - Date of the report
 * @param {string} baseUrl - Base URL for assets (defaults to leads.feistyagency.com)
 * @returns {string} Complete HTML email
 */
export function generateEmailHTML(client, leads, reportDate, baseUrl = 'https://leads.feistyagency.com') {
  const { branding } = client;
  const formattedDate = formatEmailDate(reportDate);
  
  // Logo URLs
  const clientLogoUrl = `${baseUrl}/assets/boxdivvy-logo.jpg`;
  const feistyLogoUrl = `${baseUrl}/assets/feisty-logo.svg`;
  
  const leadsHTML = leads.length > 0
    ? leads.map((lead, i) => generateLeadRow(lead, i, branding)).join('')
    : `
      <tr>
        <td style="padding: 40px; text-align: center; background: #fafafa; border-radius: 12px; color: #888; font-size: 15px;">
          No new leads today
        </td>
      </tr>
    `;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${client.name} - Daily Leads Report</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background: linear-gradient(135deg, #e8e8e8 0%, #d4d4d4 100%); -webkit-font-smoothing: antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background: linear-gradient(135deg, #e8e8e8 0%, #d4d4d4 100%); padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px;">
          
          <!-- Header -->
          <tr>
            <td style="padding: 40px; background: linear-gradient(145deg, #ffffff, #f5f5f5); border-radius: 24px; text-align: center; box-shadow: 20px 20px 40px rgba(0, 0, 0, 0.1), -20px -20px 40px rgba(255, 255, 255, 0.9);">
              <img src="${clientLogoUrl}" alt="${client.name}" style="max-width: 180px; height: auto; margin-bottom: 20px;">
              <h1 style="margin: 0 0 8px 0; font-size: 24px; font-weight: 700; color: #1a1a1a;">Daily Leads Report</h1>
              <p style="margin: 0; font-size: 14px; color: #888;">${formattedDate}</p>
              
              <!-- Stats Badge -->
              <table cellpadding="0" cellspacing="0" style="margin: 24px auto 0;">
                <tr>
                  <td style="padding: 16px 32px; background: linear-gradient(145deg, #1a1a1a, #2d2d2d); border-radius: 12px; text-align: center;">
                    <span style="font-size: 36px; font-weight: 800; color: ${branding.accentColor};">${leads.length}</span>
                    <p style="margin: 4px 0 0 0; font-size: 11px; color: rgba(255, 255, 255, 0.6); text-transform: uppercase; letter-spacing: 1px;">New Leads</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          
          <!-- Spacer -->
          <tr><td style="height: 24px;"></td></tr>
          
          <!-- Leads Section -->
          <tr>
            <td>
              <table width="100%" cellpadding="0" cellspacing="0">
                ${leadsHTML}
              </table>
            </td>
          </tr>
          
          <!-- Spacer -->
          <tr><td style="height: 24px;"></td></tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 32px; text-align: center;">
              <p style="margin: 0 0 12px 0; font-size: 11px; color: #aaa; text-transform: uppercase; letter-spacing: 2px;">Powered by</p>
              <a href="${AGENCY_BRANDING.website}" target="_blank" style="display: inline-block;">
                <img src="${feistyLogoUrl}" alt="${AGENCY_BRANDING.name}" style="height: 20px; width: auto; opacity: 0.7;">
              </a>
              <p style="margin: 8px 0 0 0; font-size: 12px; color: #999;">${AGENCY_BRANDING.tagline}</p>
              <p style="margin: 16px 0 0 0; font-size: 11px; color: #ccc;">
                This is an automated daily leads report.<br>
                &copy; ${new Date().getFullYear()} ${client.name}. All rights reserved.
              </p>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate plain text version of the email
 * @param {Object} client - Client configuration
 * @param {Array} leads - Array of parsed leads
 * @param {Date} reportDate - Date of the report
 * @returns {string} Plain text email content
 */
export function generateEmailText(client, leads, reportDate) {
  const formattedDate = formatEmailDate(reportDate);
  
  let text = `${client.name} - Daily Leads Report\n`;
  text += `${formattedDate}\n`;
  text += `${'='.repeat(50)}\n\n`;
  text += `${leads.length} NEW LEADS\n\n`;
  
  if (leads.length === 0) {
    text += `No new leads today.\n`;
  } else {
    leads.forEach((lead, index) => {
      text += `${'─'.repeat(40)}\n`;
      text += `LEAD #${index + 1}\n`;
      text += `Received: ${formatLeadTime(lead.createdTime)}\n\n`;
      
      Object.entries(lead.fields).forEach(([name, value]) => {
        text += `${name}: ${value || 'Not provided'}\n`;
      });
      
      text += `\n`;
    });
  }
  
  text += `${'─'.repeat(40)}\n\n`;
  text += `Powered by ${AGENCY_BRANDING.name}\n`;
  text += `${AGENCY_BRANDING.tagline}\n`;
  text += `${AGENCY_BRANDING.website}\n`;
  
  return text;
}
