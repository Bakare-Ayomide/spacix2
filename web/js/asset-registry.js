// Central Frontend Asset Registry & Dynamic Loader for Flontmie

let assetCache = new Map();
let loaded = false;

const DEFAULT_ASSETS = {
  'hero_banner': './brand/logo.png',
  'effects_human': './brand/logo.png',
  'effects_bold': './brand/logo.png',
  'video_studio_preview': './brand/logo.png',
  'image_studio_preview': './brand/logo.png',
  'music_video_thumbnail': './brand/logo.png',
  'logo_brand': './brand/logo.png',
  'favicon_brand': './brand/favicon.png'
};

export async function initAssetRegistry() {
  if (loaded) return;
  try {
    const res = await fetch('/api/admin/frontend-assets.php');
    const data = await res.json();
    if (data.success && Array.isArray(data.assets)) {
      data.assets.forEach(a => {
        if (a.asset_key && a.file_url) {
          assetCache.set(a.asset_key, a.file_url);
        }
      });
      loaded = true;
    }
  } catch (e) {
    console.warn("Asset registry offline, using defaults:", e);
  }
}

export function getAsset(key, fallback = './brand/logo.png') {
  if (assetCache.has(key)) {
    return assetCache.get(key);
  }
  return DEFAULT_ASSETS[key] || fallback;
}
