/**
 * Facebook Leads Daily Roundup Worker
 * 
 * A Cloudflare Worker that fetches leads from Facebook Instant Forms
 * and sends a branded daily email roundup.
 * 
 * Features:
 * - Daily email at 1pm AEDT
 * - Public dashboard at /clientname with password-protected sensitive data
 * - Editable recipient list with KV persistence
 * - Manual resend report button
 * - Static asset serving for logos
 */

import { CLIENTS, AGENCY_BRANDING } from './clients.js';
import { getTodaysLeads, fetchLeadsFromForm, parseLeadData } from './facebook.js';
import { syncLeadsToGoogleSheets } from './google-sheets.js';
import { generateEmailHTML, generateEmailText } from './email-template.js';
import { generateDashboardHTML } from './dashboard-template.js';
import { sendEmail } from './email.js';
import { BOXDIVVY_LOGO_BASE64, FEISTY_LOGO_BASE64 } from './logo-data.js';

/**
 * Handle static asset requests
 * @param {string} path - Request path
 * @returns {Response|null} Response if asset found, null otherwise
 */
async function handleAssetRequest(path) {
  // Box Divvy logo
  if (path === '/assets/boxdivvy-logo.jpg') {
    const binary = Uint8Array.from(atob(BOXDIVVY_LOGO_BASE64), c => c.charCodeAt(0));
    return new Response(binary, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
  
  // Feisty Agency logo - serve from embedded base64
  if (path === '/assets/feisty-logo.svg') {
    const svg = atob(FEISTY_LOGO_BASE64);
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=31536000',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
  
  return null;
}

/**
 * Get recipients for a client (from KV or default)
 * @param {string} clientId - Client identifier
 * @param {Object} env - Cloudflare Worker environment
 * @returns {Promise<Array>} Array of recipient emails
 */
async function getRecipients(clientId, env) {
  const client = CLIENTS[clientId];
  if (!client) return [];
  
  // Try to get from KV first
  if (env.LEADS_CONFIG) {
    try {
      const stored = await env.LEADS_CONFIG.get(`recipients:${clientId}`, 'json');
      if (stored && Array.isArray(stored) && stored.length > 0) {
        return stored;
      }
    } catch (error) {
      console.error('Error reading from KV:', error);
    }
  }
  
  // Fall back to default recipients
  return client.recipients || [];
}

/**
 * Save recipients for a client to KV
 * @param {string} clientId - Client identifier
 * @param {Array} recipients - Array of recipient emails
 * @param {Object} env - Cloudflare Worker environment
 * @returns {Promise<boolean>} Success status
 */
async function saveRecipients(clientId, recipients, env) {
  if (!env.LEADS_CONFIG) {
    throw new Error('KV namespace not configured');
  }
  
  await env.LEADS_CONFIG.put(`recipients:${clientId}`, JSON.stringify(recipients));
  return true;
}

/**
 * Get leads for different time periods
 * @param {string} formId - Facebook form ID
 * @param {string} accessToken - Facebook access token
 * @returns {Promise<Object>} Object with leads24h and leads7d arrays
 */
async function getLeadsByPeriod(formId, accessToken) {
  // Fetch all leads from the form
  const rawLeads = await fetchLeadsFromForm(formId, accessToken);
  
  const now = new Date();
  const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const cutoff7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  
  const leads24h = [];
  const leads7d = [];
  
  for (const lead of rawLeads) {
    const leadTime = new Date(lead.created_time);
    const parsed = parseLeadData(lead);
    
    if (leadTime > cutoff24h) {
      leads24h.push(parsed);
    } else if (leadTime > cutoff7d) {
      leads7d.push(parsed);
    }
  }
  
  // Sort by most recent first
  leads24h.sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));
  leads7d.sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));
  
  return { leads24h, leads7d };
}

/**
 * Process leads for a single client and send email
 * @param {string} clientId - Client identifier
 * @param {Object} env - Cloudflare Worker environment
 * @param {Array} customRecipients - Optional custom recipients (overrides stored)
 * @returns {Promise<Object>} Result of processing
 */
async function processClientLeads(clientId, env, customRecipients = null) {
  const client = CLIENTS[clientId];
  
  if (!client) {
    throw new Error(`Client not found: ${clientId}`);
  }
  
  console.log(`Processing leads for ${client.name}...`);
  
  // Get Facebook access token from environment
  const accessToken = env.FB_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error('FB_ACCESS_TOKEN is not configured');
  }
  
  // Fetch today's leads
  const leads = await getTodaysLeads(client.formId, accessToken);
  console.log(`Found ${leads.length} leads for ${client.name}`);
  
  // Sync to Google Sheets if configured
  let sheetsSyncResult = null;
  if (client.googleSheets && env.GOOGLE_SERVICE_ACCOUNT) {
    try {
      const credentials = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
      // Get raw leads for sheets (need original format)
      const rawLeads = await fetchLeadsFromForm(client.formId, accessToken);
      sheetsSyncResult = await syncLeadsToGoogleSheets(
        rawLeads,
        client,
        credentials
      );
      console.log(`Google Sheets sync result:`, sheetsSyncResult);
    } catch (error) {
      console.error('Google Sheets sync error:', error);
      sheetsSyncResult = { success: false, error: error.message };
    }
  }
  
  // Get recipients (custom or from KV/default)
  const recipients = customRecipients || await getRecipients(clientId, env);
  if (recipients.length === 0) {
    throw new Error('No recipients configured');
  }
  
  // Generate email content with base URL for assets
  const reportDate = new Date();
  const baseUrl = 'https://leads.feistyagency.com';
  const html = generateEmailHTML(client, leads, reportDate, baseUrl);
  const text = generateEmailText(client, leads, reportDate);
  
  // Send email to all recipients
  const result = await sendEmail({
    to: recipients,
    subject: `${client.name} - Daily Leads Report (${leads.length} new leads)`,
    html,
    text,
    fromName: `${client.name} Leads`,
    fromEmail: env.FROM_EMAIL || 'leads@feistyagency.com'
  }, env);
  
  return {
    client: client.name,
    leadsCount: leads.length,
    recipients: recipients,
    emailResult: result,
    sheetsSyncResult: sheetsSyncResult
  };
}

/**
 * Process all clients
 * @param {Object} env - Cloudflare Worker environment
 * @returns {Promise<Array>} Results for all clients
 */
async function processAllClients(env) {
  const results = [];
  
  for (const clientId of Object.keys(CLIENTS)) {
    try {
      const result = await processClientLeads(clientId, env);
      results.push({ success: true, ...result });
    } catch (error) {
      console.error(`Error processing ${clientId}:`, error);
      results.push({ 
        success: false, 
        client: clientId, 
        error: error.message 
      });
    }
  }
  
  return results;
}

/**
 * Sync Google Sheets for all clients (hourly)
 */
async function syncSheetsForAllClients(env) {
  const results = [];
  
  for (const clientId of Object.keys(CLIENTS)) {
    const client = CLIENTS[clientId];
    
    if (!client.googleSheets || !env.GOOGLE_SERVICE_ACCOUNT) {
      continue;
    }
    
    try {
      const credentials = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
      const accessToken = env.FB_ACCESS_TOKEN;
      
      if (!accessToken) {
        throw new Error('FB_ACCESS_TOKEN is not configured');
      }
      
      // Get raw leads for sheets
      const rawLeads = await fetchLeadsFromForm(client.formId, accessToken);
      const sheetsSyncResult = await syncLeadsToGoogleSheets(
        rawLeads,
        client,
        credentials
      );
      
      results.push({
        success: true,
        client: client.name,
        ...sheetsSyncResult
      });
    } catch (error) {
      console.error(`Error syncing sheets for ${clientId}:`, error);
      results.push({
        success: false,
        client: clientId,
        error: error.message
      });
    }
  }
  
  return results;
}

/**
 * Handle scheduled trigger (cron)
 * - Hourly (0 * * * *): Google Sheets sync only
 * - Daily at 2am UTC / 1pm AEDT (0 2 * * *): Email report
 */
async function handleScheduled(event, env, ctx) {
  const now = new Date();
  const utcHour = now.getUTCHours();
  
  console.log(`Scheduled trigger fired at: ${now.toISOString()}, UTC hour: ${utcHour}`);
  
  try {
    // Always sync Google Sheets (hourly)
    const sheetsResults = await syncSheetsForAllClients(env);
    console.log('Sheets sync complete:', JSON.stringify(sheetsResults, null, 2));
    
    // Only send email at 2am UTC (1pm AEDT)
    if (utcHour === 2) {
      console.log('Daily email time - processing all clients for email...');
      const emailResults = await processAllClients(env);
      console.log('Email processing complete:', JSON.stringify(emailResults, null, 2));
      return { sheetsResults, emailResults };
    }
    
    return { sheetsResults, emailResults: null };
  } catch (error) {
    console.error('Scheduled job failed:', error);
    throw error;
  }
}

/**
 * Handle HTTP requests
 */
async function handleRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const baseUrl = `${url.protocol}//${url.host}`;
  
  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }
  
  // Handle static assets first
  if (path.startsWith('/assets/')) {
    const assetResponse = await handleAssetRequest(path);
    if (assetResponse) {
      return assetResponse;
    }
  }
  
  // API: Save recipients
  if (path.startsWith('/api/recipients/') && request.method === 'POST') {
    const clientId = path.replace('/api/recipients/', '');
    
    if (!CLIENTS[clientId]) {
      return new Response(JSON.stringify({ success: false, error: 'Client not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
    
    try {
      const body = await request.json();
      const recipients = body.recipients;
      
      if (!Array.isArray(recipients) || recipients.length === 0) {
        return new Response(JSON.stringify({ success: false, error: 'Invalid recipients' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }
      
      await saveRecipients(clientId, recipients, env);
      
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Recipients saved',
        recipients 
      }), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    } catch (error) {
      return new Response(JSON.stringify({ success: false, error: error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }
  
  // API: Get recipients
  if (path.startsWith('/api/recipients/') && request.method === 'GET') {
    const clientId = path.replace('/api/recipients/', '');
    
    if (!CLIENTS[clientId]) {
      return new Response(JSON.stringify({ success: false, error: 'Client not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
    
    try {
      const recipients = await getRecipients(clientId, env);
      return new Response(JSON.stringify({ success: true, recipients }), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    } catch (error) {
      return new Response(JSON.stringify({ success: false, error: error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }
  
  // API: Send report now
  if (path.startsWith('/api/send/') && request.method === 'POST') {
    const clientId = path.replace('/api/send/', '');
    
    if (!CLIENTS[clientId]) {
      return new Response(JSON.stringify({ success: false, error: 'Client not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
    
    try {
      const body = await request.json();
      const recipients = body.recipients;
      
      if (!Array.isArray(recipients) || recipients.length === 0) {
        return new Response(JSON.stringify({ success: false, error: 'Invalid recipients' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }
      
      // Also save the recipients for future daily emails
      await saveRecipients(clientId, recipients, env);
      
      // Send the report
      const result = await processClientLeads(clientId, env, recipients);
      
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Report sent',
        ...result 
      }), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    } catch (error) {
      return new Response(JSON.stringify({ success: false, error: error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }
  
  // Health check endpoint
  if (path === '/health') {
    return new Response(JSON.stringify({
      status: 'ok',
      timestamp: new Date().toISOString(),
      clients: Object.keys(CLIENTS),
      agency: AGENCY_BRANDING.name
    }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  // Manual trigger endpoint (requires secret key)
  if (path === '/trigger') {
    const authHeader = request.headers.get('Authorization');
    const expectedKey = env.TRIGGER_SECRET;
    
    if (expectedKey && authHeader !== `Bearer ${expectedKey}`) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    try {
      const results = await processAllClients(env);
      return new Response(JSON.stringify({
        success: true,
        timestamp: new Date().toISOString(),
        results
      }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (error) {
      return new Response(JSON.stringify({
        success: false,
        error: error.message
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
  
  // Trigger for specific client
  if (path.startsWith('/trigger/')) {
    const clientId = path.replace('/trigger/', '');
    const authHeader = request.headers.get('Authorization');
    const expectedKey = env.TRIGGER_SECRET;
    
    if (expectedKey && authHeader !== `Bearer ${expectedKey}`) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    try {
      const result = await processClientLeads(clientId, env);
      return new Response(JSON.stringify({
        success: true,
        timestamp: new Date().toISOString(),
        result
      }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (error) {
      return new Response(JSON.stringify({
        success: false,
        error: error.message
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
  
  // Force sync endpoint to bypass deduplication
  if (path.startsWith('/force-sync')) {
    const clientId = url.searchParams.get('client') || 'boxdivvy';
    const client = CLIENTS[clientId];
    
    if (!client) {
      return new Response(JSON.stringify({ error: 'Client not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }
    
    const accessToken = env.FB_ACCESS_TOKEN;
    if (!accessToken) {
      return new Response(JSON.stringify({ error: 'FB_ACCESS_TOKEN not set' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    
    try {
      // Fetch all leads
      const allLeads = await fetchLeadsFromForm(client.formId, accessToken);
      console.log(`Force sync: fetched ${allLeads.length} leads`);
      
      // Sync to Google Sheets if configured
      if (client.googleSheets && env.GOOGLE_SERVICE_ACCOUNT) {
        const credentials = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
        const syncResult = await syncLeadsToGoogleSheets(
          allLeads,
          client,
          credentials
        );
        
        return new Response(JSON.stringify({
          success: true,
          message: `Force synced ${allLeads.length} leads`,
          syncResult
        }), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      return new Response(JSON.stringify({
        success: true,
        message: 'No Google Sheets config for this client'
      }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (error) {
      console.error('Force sync error:', error);
      return new Response(JSON.stringify({
        success: false,
        error: error.message
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
  
  // Preview email template (for testing)
  if (path === '/preview') {
    const clientId = url.searchParams.get('client') || 'boxdivvy';
    const client = CLIENTS[clientId];
    
    if (!client) {
      return new Response('Client not found', { status: 404 });
    }
    
    // Generate preview with sample data
    const sampleLeads = [
      {
        id: 'sample-1',
        createdTime: new Date().toISOString(),
        fields: {
          'Full Name': 'John Smith',
          'Email': 'john.smith@example.com',
          'Phone Number': '+61 400 123 456',
          'Post Code': '3000',
          'Best Time For Call': 'Tomorrow at 2pm AEDT'
        }
      },
      {
        id: 'sample-2',
        createdTime: new Date(Date.now() - 3600000).toISOString(),
        fields: {
          'Full Name': 'Jane Doe',
          'Email': 'jane.doe@example.com',
          'Phone Number': '+61 400 789 012',
          'Post Code': '2000',
          'Best Time For Call': 'Friday at 10am AEDT'
        }
      }
    ];
    
    const html = generateEmailHTML(client, sampleLeads, new Date(), baseUrl);
    return new Response(html, {
      headers: { 'Content-Type': 'text/html' }
    });
  }
  
  // PUBLIC DASHBOARD: /clientname
  // Check if the path matches a client ID
  const clientId = path.replace('/', '').toLowerCase();
  if (clientId && CLIENTS[clientId]) {
    const client = { ...CLIENTS[clientId], id: clientId };
    
    // Get recipients from KV or default
    const recipients = await getRecipients(clientId, env);
    client.recipients = recipients;
    
    // Get Facebook access token
    const accessToken = env.FB_ACCESS_TOKEN;
    if (!accessToken) {
      return new Response('Configuration error: FB_ACCESS_TOKEN not set', { status: 500 });
    }
    
    try {
      // Fetch leads for last 24h and 7 days
      const { leads24h, leads7d } = await getLeadsByPeriod(client.formId, accessToken);
      
      // Sync to Google Sheets if configured (on dashboard visit)
      if (client.googleSheets && env.GOOGLE_SERVICE_ACCOUNT) {
        try {
          const credentials = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
          const rawLeads = await fetchLeadsFromForm(client.formId, accessToken);
          const syncResult = await syncLeadsToGoogleSheets(
            rawLeads,
            client,
            credentials
          );
          console.log(`Dashboard sync to Google Sheets:`, syncResult);
        } catch (error) {
          console.error('Dashboard Google Sheets sync error:', error);
        }
      }
      
      // Generate dashboard HTML with base URL for assets
      const html = generateDashboardHTML(client, leads24h, leads7d, baseUrl);
      
      return new Response(html, {
        headers: { 
          'Content-Type': 'text/html',
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        }
      });
    } catch (error) {
      console.error('Dashboard error:', error);
      return new Response(`Error loading dashboard: ${error.message}`, { status: 500 });
    }
  }
  
  // Root path - show available endpoints and client dashboards
  if (path === '/' || path === '') {
    const clientLinks = Object.entries(CLIENTS).map(([id, client]) => 
      `<li><a href="/${id}">${client.name}</a></li>`
    ).join('');
    
    return new Response(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Leads Dashboard</title>
        <style>
          body { font-family: -apple-system, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px; }
          h1 { color: #1a1a1a; }
          ul { list-style: none; padding: 0; }
          li { margin: 10px 0; }
          a { color: #f5a623; text-decoration: none; font-weight: 600; }
          a:hover { text-decoration: underline; }
          .api { margin-top: 40px; padding-top: 20px; border-top: 1px solid #eee; }
          code { background: #f5f5f5; padding: 2px 6px; border-radius: 4px; }
        </style>
      </head>
      <body>
        <h1>📊 Leads Dashboard</h1>
        <h2>Client Dashboards</h2>
        <ul>${clientLinks}</ul>
        <div class="api">
          <h3>API Endpoints</h3>
          <ul>
            <li><code>/health</code> - Health check</li>
            <li><code>/trigger</code> - Manual email trigger (requires auth)</li>
            <li><code>/preview?client=boxdivvy</code> - Email preview</li>
            <li><code>/api/recipients/:clientId</code> - GET/POST recipients</li>
            <li><code>/api/send/:clientId</code> - POST to send report now</li>
          </ul>
        </div>
        <p style="margin-top: 40px; color: #999; font-size: 12px;">Powered by FEISTY Agency</p>
      </body>
      </html>
    `, {
      headers: { 'Content-Type': 'text/html' }
    });
  }
  
  // 404 for unknown paths
  return new Response('Not found', { status: 404 });
}

// Export handlers
export default {
  fetch: handleRequest,
  scheduled: handleScheduled
};
