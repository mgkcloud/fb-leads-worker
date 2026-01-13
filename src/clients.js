/**
 * Multi-Client Configuration
 * 
 * Each client has their own branding, Facebook form, email recipients,
 * and Google Sheets configuration with custom field mappings.
 * Add new clients by adding entries to the CLIENTS object.
 */

export const CLIENTS = {
  boxdivvy: {
    name: "Box Divvy",
    formId: "1443653413789431",
    // Email recipients - add more emails to this array
    recipients: [
      "will@feistyagency.com"
    ],
    // Google Sheets configuration
    googleSheets: {
      spreadsheetId: "1vmatVHOxrY04FCmxz51vxcEDXPaE5_2CHzMR95wtv2U",
      sheetName: "2026 registrations",
      // Map by column index (0=A, 1=B, etc.) -> Facebook Field Data
      columnMapping: {
        0: { type: 'created_time' },                                    // Column A - Date/Time
        1: { type: 'field', fbField: 'full_name' },                     // Column B - Full Name
        2: { type: 'field', fbField: 'post_code' },                     // Column C - Suburb
        3: { type: 'field', fbField: 'email' },                         // Column D - Email
        4: { type: 'field', fbField: 'phone_number' },                  // Column E - Phone Number
        5: { type: 'field', fbField: 'post_code' },                     // Column F - Full Address
        6: { type: 'field', fbField: 'whats_your_best_time_for_an_intro_call', format: 'datetime' }, // Column G - Best Time
        7: { type: 'static', value: '' }                                // Column H - Communication Timeline
      },
      // Which column header to use for deduplication (checks if value exists in this column)
      dedupeHeader: 'Email'
    },
    branding: {
      logoUrl: "/assets/boxdivvy-logo.jpg",
      primaryColor: "#1a1a1a",
      accentColor: "#f5a623",
      backgroundColor: "#fafafa",
      textColor: "#333333",
      tagline: "The Unsupermarket",
      style: "embossed"
    }
  }
};

// Agency branding for footer
export const AGENCY_BRANDING = {
  name: "FEISTY Agency",
  website: "https://feistyagency.com",
  logoUrl: "/assets/feisty-logo.svg",
  tagline: "AI-Enhanced Meta Ads",
  primaryColor: "#0a0a0a",
  accentColor: "#4ade80"
};
