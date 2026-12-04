// ============================================================
// loadScript — charge un script classique (UMD) une seule fois (F.1, F.2)
//
// Pour les bibliothèques qui ne sont utiles que dans Créer (QR codes) :
// elles ne sont téléchargées qu'au moment où l'on s'en sert.
// ============================================================

const loading = new Map();

/**
 * @param {string} url
 * @param {string} globalName  Nom de la variable globale déclarée par le script
 * @returns {Promise<any>}     La variable globale
 */
export function loadScript(url, globalName) {
  if (globalThis[globalName]) return Promise.resolve(globalThis[globalName]);
  if (loading.has(url)) return loading.get(url);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url;
    s.async = true;
    s.onload = () => globalThis[globalName]
      ? resolve(globalThis[globalName])
      : reject(new Error(`${globalName} absent après chargement`));
    s.onerror = () => { loading.delete(url); reject(new Error(`Téléchargement impossible : ${url}`)); };
    document.head.appendChild(s);
  });
  loading.set(url, p);
  return p;
}

/** Bibliothèques (versions figées). */
export const LIBS = {
  qrcode: { url: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', global: 'qrcode' },
  jsQR:   { url: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',          global: 'jsQR' },
};

export const loadLib = (name) => loadScript(LIBS[name].url, LIBS[name].global);
