/**
 * Email Sending Module
 * 
 * Uses Brevo (formerly Sendinblue) API for sending emails.
 * Cloudflare Workers compatible.
 */

/**
 * Send email using Brevo API
 * @param {Object} options - Email options
 * @param {string|Array} options.to - Recipient email(s) - can be string or array
 * @param {string} options.subject - Email subject
 * @param {string} options.html - HTML content
 * @param {string} options.text - Plain text content
 * @param {string} options.fromEmail - Sender email
 * @param {string} options.fromName - Sender name
 * @param {string} apiKey - Brevo API key
 * @returns {Promise<Object>} Response from Brevo API
 */
export async function sendEmailWithBrevo(options, apiKey) {
  const { to, subject, html, text, fromEmail, fromName } = options;
  
  // Convert recipients to Brevo format: [{ email: "...", name: "..." }]
  let recipients;
  if (Array.isArray(to)) {
    recipients = to.map(email => ({ email }));
  } else {
    recipients = [{ email: to }];
  }
  
  const payload = {
    sender: {
      name: fromName || 'Leads Report',
      email: fromEmail || 'leads@feistyagency.com'
    },
    to: recipients,
    subject,
    htmlContent: html,
    textContent: text
  };
  
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  
  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(`Brevo API Error: ${JSON.stringify(data)}`);
  }
  
  return data;
}

/**
 * Send email using the configured provider (Brevo)
 * @param {Object} options - Email options
 * @param {Object} env - Cloudflare Worker environment
 * @returns {Promise<Object>} Response from email provider
 */
export async function sendEmail(options, env) {
  if (!env.BREVO_API_KEY) {
    throw new Error('BREVO_API_KEY is not configured. Set it using: wrangler secret put BREVO_API_KEY');
  }
  
  console.log(`Sending email to ${Array.isArray(options.to) ? options.to.join(', ') : options.to}...`);
  return sendEmailWithBrevo(options, env.BREVO_API_KEY);
}

/**
 * Send email to multiple recipients (batch)
 * @param {Object} options - Email options (to should be an array)
 * @param {Object} env - Cloudflare Worker environment
 * @returns {Promise<Object>} Response from email provider
 */
export async function sendBatchEmail(options, env) {
  // Brevo supports up to 99 recipients in a single API call
  // For larger lists, we'd need to batch
  const MAX_RECIPIENTS = 99;
  const recipients = Array.isArray(options.to) ? options.to : [options.to];
  
  if (recipients.length <= MAX_RECIPIENTS) {
    return sendEmail(options, env);
  }
  
  // Batch send for large recipient lists
  const results = [];
  for (let i = 0; i < recipients.length; i += MAX_RECIPIENTS) {
    const batch = recipients.slice(i, i + MAX_RECIPIENTS);
    const result = await sendEmail({ ...options, to: batch }, env);
    results.push(result);
  }
  
  return { batches: results, totalRecipients: recipients.length };
}
