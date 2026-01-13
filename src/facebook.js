/**
 * Facebook Graph API Integration
 * 
 * Fetches leads from Facebook Instant Forms using the Marketing API.
 */

const GRAPH_API_VERSION = "v18.0";
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

/**
 * Fetch leads from a Facebook form
 * @param {string} formId - The Facebook form ID
 * @param {string} accessToken - Facebook access token with leads_retrieval permission
 * @param {string} since - Optional ISO date string to filter leads created after this time
 * @returns {Promise<Array>} Array of lead objects
 */
export async function fetchLeadsFromForm(formId, accessToken, since = null) {
  const fields = "id,created_time,field_data";
  let url = `${GRAPH_API_BASE}/${formId}/leads?access_token=${accessToken}&fields=${fields}`;
  
  // If since is provided, filter leads created after that time
  if (since) {
    url += `&filtering=[{"field":"time_created","operator":"GREATER_THAN","value":${Math.floor(new Date(since).getTime() / 1000)}}]`;
  }
  
  const allLeads = [];
  let hasMore = true;
  
  while (hasMore) {
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.error) {
      throw new Error(`Facebook API Error: ${data.error.message}`);
    }
    
    if (data.data && data.data.length > 0) {
      allLeads.push(...data.data);
    }
    
    // Check for pagination
    if (data.paging && data.paging.next) {
      url = data.paging.next;
    } else {
      hasMore = false;
    }
  }
  
  return allLeads;
}

/**
 * Parse lead field data into a structured object
 * @param {Object} lead - Raw lead object from Facebook API
 * @returns {Object} Structured lead data
 */
export function parseLeadData(lead) {
  const parsed = {
    id: lead.id,
    createdTime: lead.created_time,
    fields: {}
  };
  
  if (lead.field_data) {
    for (const field of lead.field_data) {
      // Clean up field names (replace underscores, remove special chars)
      const fieldName = field.name
        .replace(/_/g, ' ')
        .replace(/[?']/g, '')
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
      
      parsed.fields[fieldName] = field.values ? field.values[0] : '';
    }
  }
  
  return parsed;
}

/**
 * Get leads from the last 24 hours
 * @param {string} formId - The Facebook form ID
 * @param {string} accessToken - Facebook access token
 * @returns {Promise<Array>} Array of parsed lead objects
 */
export async function getTodaysLeads(formId, accessToken) {
  // Get leads from the last 24 hours
  const since = new Date();
  since.setHours(since.getHours() - 24);
  
  const rawLeads = await fetchLeadsFromForm(formId, accessToken);
  
  // Filter to only leads from the last 24 hours and parse them
  const cutoffTime = since.getTime();
  const todaysLeads = rawLeads
    .filter(lead => new Date(lead.created_time).getTime() > cutoffTime)
    .map(parseLeadData);
  
  return todaysLeads;
}
