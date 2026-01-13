/**
 * Static Assets Module
 * 
 * Serves logo images and other static assets from the worker.
 * Box Divvy logo is embedded as base64, Feisty logo is proxied from their site.
 */

// Box Divvy logo as base64 (will be populated during build)
// For now, we'll serve it from a data URL or proxy
export const ASSETS = {
  boxdivvy: {
    // Logo will be served at /assets/boxdivvy-logo.jpg
    logoPath: '/assets/boxdivvy-logo.jpg',
    logoUrl: 'https://leads.feistyagency.com/assets/boxdivvy-logo.jpg'
  },
  feisty: {
    logoPath: '/assets/feisty-logo.svg',
    logoUrl: 'https://feistyagency.com/images/feistylogo.svg'
  }
};

/**
 * Handle static asset requests
 * @param {string} path - Request path
 * @param {Object} env - Worker environment
 * @returns {Response|null} Response if asset found, null otherwise
 */
export async function handleAssetRequest(path, env) {
  // Box Divvy logo
  if (path === '/assets/boxdivvy-logo.jpg') {
    // Fetch from the stored base64 or return embedded image
    const logoBase64 = env.BOXDIVVY_LOGO_BASE64;
    if (logoBase64) {
      const binary = Uint8Array.from(atob(logoBase64), c => c.charCodeAt(0));
      return new Response(binary, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=31536000'
        }
      });
    }
    
    // Fallback: proxy from a hosted location or return 404
    return new Response('Logo not configured', { status: 404 });
  }
  
  // Feisty Agency logo - proxy from their site
  if (path === '/assets/feisty-logo.svg') {
    try {
      const response = await fetch('https://feistyagency.com/images/feistylogo.svg');
      const svg = await response.text();
      return new Response(svg, {
        headers: {
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'public, max-age=86400'
        }
      });
    } catch (error) {
      return new Response('Logo not available', { status: 500 });
    }
  }
  
  return null;
}

/**
 * Get the logo URL for a client
 * @param {string} clientId - Client identifier
 * @param {Request} request - Original request for building absolute URLs
 * @returns {string} Logo URL
 */
export function getLogoUrl(clientId, request) {
  const url = new URL(request.url);
  const baseUrl = `${url.protocol}//${url.host}`;
  
  if (clientId === 'boxdivvy') {
    return `${baseUrl}/assets/boxdivvy-logo.jpg`;
  }
  
  return `${baseUrl}/assets/${clientId}-logo.png`;
}

/**
 * Get the Feisty Agency logo URL
 * @param {Request} request - Original request for building absolute URLs
 * @returns {string} Logo URL
 */
export function getFeistyLogoUrl(request) {
  const url = new URL(request.url);
  const baseUrl = `${url.protocol}//${url.host}`;
  return `${baseUrl}/assets/feisty-logo.svg`;
}
