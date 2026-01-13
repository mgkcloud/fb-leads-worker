import jwt from '@tsndr/cloudflare-worker-jwt';

/**
 * Get Google Sheets API access token using JWT
 */
async function getAccessToken(serviceAccountKey) {
  const now = Math.floor(Date.now() / 1000);
  const expiresIn = 3600;
  
  const header = {
    alg: 'RS256',
    typ: 'JWT',
  };

  const payload = {
    iss: serviceAccountKey.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + expiresIn,
  };

  const token = await jwt.sign(payload, serviceAccountKey.private_key, {
    algorithm: 'RS256',
    header,
  });

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: token,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to get access token: ${error}`);
  }

  const data = await response.json();
  return data.access_token;
}

/**
 * Get sheet headers (first row)
 */
async function getSheetHeaders(accessToken, spreadsheetId, sheetName) {
  const range = `'${sheetName}'!1:1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Failed to get sheet headers: ${await response.text()}`);
  }

  const data = await response.json();
  return data.values?.[0] || [];
}

/**
 * Get all sheet values for deduplication
 */
async function getSheetValues(accessToken, spreadsheetId, sheetName) {
  const range = `'${sheetName}'!A:Z`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Failed to get sheet values: ${await response.text()}`);
  }

  const data = await response.json();
  return data.values || [];
}

/**
 * Get field value from lead data
 * Facebook API returns field values in a 'values' array
 */
function getFieldValue(lead, fieldName) {
  if (!lead.field_data) return '';

  // Normalize the search field name
  const normalizedSearch = fieldName.toLowerCase().replace(/_/g, ' ').replace(/[?']/g, '');

  for (const field of lead.field_data) {
    const normalizedFieldName = field.name.toLowerCase().replace(/_/g, ' ').replace(/[?']/g, '');
    
    // Try exact match
    if (field.name === fieldName) {
      return field.values?.[0] || field.value || '';
    }
    
    // Try normalized match
    if (normalizedFieldName === normalizedSearch) {
      return field.values?.[0] || field.value || '';
    }
    
    // Fuzzy match for "best time" field
    if (normalizedSearch.includes('best') && normalizedSearch.includes('time')) {
      if (normalizedFieldName.includes('best') && normalizedFieldName.includes('time')) {
        return field.values?.[0] || field.value || '';
      }
    }
  }

  return '';
}

/**
 * Format datetime for best time to call
 */
function formatBestTimeForCall(value) {
  if (!value) return '';
  
  try {
    // Parse the datetime string if it's in ISO format
    const date = new Date(value);
    if (!isNaN(date.getTime())) {
      return date.toLocaleString('en-AU', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      });
    }
  } catch (e) {
    // If parsing fails, return the value as-is
  }
  
  return value;
}

/**
 * Build row data from lead using column index mapping
 */
function buildRow(lead, headers, columnMapping) {
  const row = [];
  
  for (let i = 0; i < headers.length; i++) {
    const mapping = columnMapping[i];
    let value = '';
    
    if (mapping) {
      if (mapping.type === 'field') {
        value = getFieldValue(lead, mapping.fbField);
        if (mapping.format === 'datetime') {
          value = formatBestTimeForCall(value);
        }
      } else if (mapping.type === 'created_time') {
        const date = new Date(lead.created_time);
        value = date.toLocaleString('en-AU', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
      } else if (mapping.type === 'static') {
        value = mapping.value || '';
      } else if (mapping.type === 'lead_id') {
        value = lead.id;
      }
    }
    
    row.push(value);
  }
  
  return row;
}

/**
 * Check if lead already exists in sheet
 */
function leadExists(lead, existingRows, dedupeColumnIndex) {
  if (dedupeColumnIndex === -1) return false;
  
  // Use getFieldValue to properly extract email
  const leadValue = getFieldValue(lead, 'email').toLowerCase();
  
  if (!leadValue) return false;
  
  return existingRows.some(row => {
    const cellValue = (row[dedupeColumnIndex] || '').toLowerCase();
    return cellValue === leadValue;
  });
}

/**
 * Append rows to Google Sheet
 */
async function appendToSheet(accessToken, spreadsheetId, sheetName, rows) {
  if (rows.length === 0) return { updatedRows: 0 };

  const range = `'${sheetName}'!A:Z`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: rows,
      majorDimension: 'ROWS',
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to append to sheet: ${error}`);
  }

  const data = await response.json();
  return { updatedRows: data.updates?.updatedRows || 0 };
}

/**
 * Main sync function
 */
export async function syncLeadsToGoogleSheets(leads, client, serviceAccountKey) {
  if (!client.googleSheets || !client.googleSheets.spreadsheetId) {
    console.log('Google Sheets not configured for this client');
    return { success: false, message: 'Google Sheets not configured' };
  }

  try {
    const { spreadsheetId, sheetName, columnMapping, dedupeHeader } = client.googleSheets;

    console.log(`Syncing ${leads.length} leads to Google Sheet: ${sheetName}`);

    // Get access token
    const accessToken = await getAccessToken(serviceAccountKey);
    console.log('Got access token');

    // Get sheet headers
    const headers = await getSheetHeaders(accessToken, spreadsheetId, sheetName);
    console.log('Sheet headers:', headers);

    // Get existing values for deduplication
    const existingRows = await getSheetValues(accessToken, spreadsheetId, sheetName);
    console.log(`Found ${existingRows.length} existing rows`);

    // Find dedupe column index
    const dedupeColumnIndex = headers.findIndex(h => h === dedupeHeader);
    console.log(`Dedupe column index: ${dedupeColumnIndex}`);

    // Filter new leads
    const newLeads = leads.filter(lead => !leadExists(lead, existingRows, dedupeColumnIndex));
    console.log(`Found ${newLeads.length} new leads to sync`);

    if (newLeads.length === 0) {
      return { success: true, message: 'No new leads to sync', updatedRows: 0 };
    }

    // Build rows
    const rows = newLeads.map(lead => buildRow(lead, headers, columnMapping));

    // Append to sheet
    const result = await appendToSheet(accessToken, spreadsheetId, sheetName, rows);

    console.log(`Successfully synced ${result.updatedRows} rows`);
    return { success: true, message: `Synced ${result.updatedRows} rows`, updatedRows: result.updatedRows };
  } catch (error) {
    console.error('Google Sheets sync error:', error.message);
    return { success: false, message: error.message };
  }
}
