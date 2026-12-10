// Netlify entry point: wires the API to Netlify Blobs and the site key.
import { createApi } from './lib/handler.js';
import { blobsStore } from './lib/store.js';

export default async (request, context) => {
  // Separate stores, so deploy previews never touch production data.
  const store = await blobsStore(`groups-${context?.deploy?.context ?? 'dev'}`);
  return createApi({ store, siteKey: process.env.CREATE_KEY })(request);
};

export const config = { path: '/api/*' };
