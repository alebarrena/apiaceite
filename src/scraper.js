const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const BASE_URL = process.env.AUTODATA_URL;
const HOME_URL = 'https://workshop.autodata-group.com';
const MODEL_SELECTION_URL = `${HOME_URL}/w2/model-selection`;
const USERNAME = process.env.AUTODATA_USER;
const PASSWORD = process.env.AUTODATA_PASS;
const HEADLESS = process.env.HEADLESS !== 'false';
const COOKIES_FILE = path.join(__dirname, '..', 'session-cookies.json');

let browserInstance = null;
let contextInstance = null;
let pageInstance = null;
let isLoggedIn = false;
let apiVersion = null;

// ─── Cola de exclusión mutua ────────────────────────────────────────────────
// Todas las peticiones comparten la misma página de Playwright. Sin esta cola,
// dos peticiones que llegan casi al mismo tiempo pueden entrar a login() en
// paralelo y rellenar/enviar el formulario sobre la misma página a la vez,
// lo que Autodata interpreta como dos sesiones simultáneas y responde con
// "Sesión activa en otro dispositivo" en la segunda. Por eso cada operación
// pública se encola y se ejecuta de a una.
let queue = Promise.resolve();
function runExclusive(fn) {
  const result = queue.then(fn, fn);
  queue = result.then(() => {}, () => {});
  return result;
}

// ─── Cookies ──────────────────────────────────────────────────────────────────

async function saveCookies() {
  if (!contextInstance) return;
  const cookies = await contextInstance.cookies();
  fs.writeFileSync(COOKIES_FILE, JSON.stringify(cookies, null, 2));
}

async function loadCookies() {
  if (!fs.existsSync(COOKIES_FILE)) return false;
  try {
    const cookies = JSON.parse(fs.readFileSync(COOKIES_FILE, 'utf8'));
    await contextInstance.addCookies(cookies);
    return true;
  } catch { return false; }
}

// ─── Browser ──────────────────────────────────────────────────────────────────

async function initBrowser() {
  if (browserInstance?.isConnected()) return;

  browserInstance = await chromium.launch({
    headless: HEADLESS,
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--window-size=1280,800']
  });
  contextInstance = await browserInstance.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 800 },
    locale: 'es-CL',
    timezoneId: 'America/Santiago'
  });
  await contextInstance.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });
  isLoggedIn = false;
}

async function getPage() {
  await initBrowser();
  if (!pageInstance || pageInstance.isClosed()) {
    pageInstance = await contextInstance.newPage();
    isLoggedIn = false;
  }
  return pageInstance;
}

// ─── Login ────────────────────────────────────────────────────────────────────

async function login() {
  const page = await getPage();

  const loaded = await loadCookies();
  if (loaded) {
    await page.goto(MODEL_SELECTION_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(2000);
    if (!page.url().includes('login')) {
      console.log('Sesión restaurada desde cookies');
      isLoggedIn = true;
      await captureApiVersion(page);
      return;
    }
  }

  console.log('Iniciando sesión en Autodata...');
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2000);

  if (!page.url().includes('login')) {
    isLoggedIn = true;
    await saveCookies();
    await page.goto(MODEL_SELECTION_URL, { waitUntil: 'domcontentloaded' });
    await captureApiVersion(page);
    return;
  }

  await page.click('#edit-name');
  await page.type('#edit-name', USERNAME, { delay: 60 });
  await page.click('#edit-pass');
  await page.type('#edit-pass', PASSWORD, { delay: 60 });
  await page.waitForTimeout(800);
  await page.click('#edit-submit');
  await page.waitForTimeout(4000);

  const sessionConflict = await page.$('a:has-text("Restablecer su sesión"), a:has-text("Reset your session")').catch(() => null);
  if (sessionConflict) {
    await sessionConflict.click();
    await page.waitForTimeout(2000);
    const closeBtn = await page.$('#cboxClose').catch(() => null);
    if (closeBtn) await closeBtn.click({ force: true });
    throw new Error(
      'Sesión activa en otro dispositivo. Se envió un email para cerrarla. ' +
      'Confirma el cierre por email y vuelve a intentar.'
    );
  }

  if (page.url().includes('login')) {
    const msg = await page.$eval('.messages', el => el.innerText.substring(0, 200)).catch(() => '');
    throw new Error(`Login fallido${msg ? ': ' + msg : ''}`);
  }

  console.log('Login exitoso');
  isLoggedIn = true;
  await saveCookies();
  await page.goto(MODEL_SELECTION_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await captureApiVersion(page);
}

async function captureApiVersion(page) {
  if (apiVersion) return;

  const vPromise = page.waitForRequest(
    req => req.url().includes('/w2/api/vehicles/manufacturers') && req.url().includes('v='),
    { timeout: 6000 }
  ).catch(() => null);

  await page.click('#manufacturer').catch(() => {});
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape').catch(() => {});

  const req = await vPromise;
  if (req) {
    apiVersion = new URL(req.url()).searchParams.get('v');
    console.log('API version:', apiVersion?.substring(0, 10) + '...');
  }
}

async function ensureLoggedIn() {
  const page = await getPage();
  if (isLoggedIn && !page.url().includes('login') && page.url() !== 'about:blank') return;
  isLoggedIn = false;
  await login();
}

// ─── API interna ──────────────────────────────────────────────────────────────

async function apiGet(urlPath, _retried = false) {
  const page = await getPage();
  const vPart = apiVersion ? `v=${apiVersion}&` : '';
  const url = `${HOME_URL}${urlPath}${urlPath.includes('?') ? '&' : '?'}${vPart}language=es-es`;

  try {
    return await page.evaluate(async (fetchUrl) => {
      const resp = await fetch(fetchUrl, { credentials: 'include' });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`HTTP ${resp.status} ${fetchUrl.split('?')[0]}: ${text.substring(0, 100)}`);
      }
      const text = await resp.text();
      if (text.trimStart().startsWith('<')) {
        throw new Error('SESSION_EXPIRED');
      }
      return JSON.parse(text);
    }, url);
  } catch (err) {
    if (!_retried && (err.message.includes('SESSION_EXPIRED') || err.message.includes('<!DOCTYPE'))) {
      console.log('Sesión expirada, re-autenticando...');
      isLoggedIn = false;
      apiVersion = null;
      await login();
      return apiGet(urlPath, true);
    }
    throw err;
  }
}

// ─── Búsqueda de vehículo ─────────────────────────────────────────────────────

function normStr(s) { return (s || '').toLowerCase().trim(); }

async function findManufacturer(name) {
  const makes = await apiGet('/w2/api/vehicles/manufacturers?language=es-es');
  const match = makes.find(m => normStr(m.manufacturer) === normStr(name));
  if (!match) {
    const opts = makes.map(m => m.manufacturer).join(', ');
    throw new Error(`Fabricante "${name}" no encontrado. Opciones: ${opts.substring(0, 200)}`);
  }
  return match;
}

async function findModel(makeId, modelName) {
  const models = await apiGet(`/w2/api/vehicles/manufacturers/${makeId}/models?region=gb`);
  // Buscar coincidencia exacta primero (ej: "Corolla (07-13)")
  let match = models.find(m => {
    const full = `${m.model}${m.subbody ? ' ' + m.subbody : ''}`;
    return normStr(full) === normStr(modelName);
  });
  // Si no, buscar por nombre parcial
  if (!match) {
    match = models.find(m => normStr(m.model) === normStr(modelName));
  }
  if (!match) {
    const opts = models.map(m => `${m.model} ${m.subbody}`).join(', ');
    throw new Error(`Modelo "${modelName}" no encontrado. Opciones: ${opts.substring(0, 300)}`);
  }
  return match;
}

async function findEngine(makeId, modelId, engineDesc) {
  const variants = await apiGet(`/w2/api/vehicles/manufacturers/${makeId}/models/${modelId}`);
  // Buscar por descripción del motor (litros, tipo)
  const match = variants.find(v => {
    const desc = `${v.litres}`.replace('.', '') + ' ' + (v.extra_info || '') + ' ' + (v.fuel || '');
    const engDescNorm = normStr(engineDesc);
    return normStr(desc).includes(engDescNorm) ||
      normStr(`${v.litres}`).includes(engDescNorm) ||
      normStr(v.extra_info || '').includes(engDescNorm) ||
      normStr(engineDesc).includes(normStr(`${v.litres}`));
  });
  if (!match) {
    const opts = variants.map(v => `${v.litres} ${v.extra_info || ''} ${v.tuning || ''}`.trim()).join(' | ');
    throw new Error(`Motor "${engineDesc}" no encontrado. Opciones: ${opts.substring(0, 300)}`);
  }
  return match;
}

// ─── Endpoints públicos ───────────────────────────────────────────────────────

async function getManufacturers() {
  await ensureLoggedIn();
  const data = await apiGet('/w2/api/vehicles/manufacturers?language=es-es');
  return data.map(m => m.manufacturer).sort();
}

async function getModels(manufacturer) {
  await ensureLoggedIn();
  const make = await findManufacturer(manufacturer);
  const data = await apiGet(`/w2/api/vehicles/manufacturers/${make.manufacturer_id}/models?region=gb`);
  return data.map(m => `${m.model}${m.subbody ? ' ' + m.subbody : ''}`).sort();
}

async function getEngines(manufacturer, model) {
  await ensureLoggedIn();
  const make = await findManufacturer(manufacturer);
  const modelObj = await findModel(make.manufacturer_id, model);
  const data = await apiGet(`/w2/api/vehicles/manufacturers/${make.manufacturer_id}/models/${modelObj.model_id}`);
  return data.map(v => ({
    motor: `${v.litres} ${v.extra_info || ''}`.trim(),
    codigo_motor: v.enginecode,
    kw: v.kw,
    hp: v.din_hp,
    combustible: v.fuel === 'P' ? 'Gasolina' : v.fuel === 'D' ? 'Diesel' : v.fuel,
    anios: `${v.start_year}-${v.end_year}`,
    mid: v.mid
  }));
}

async function getOilInfo(manufacturer, model, engine) {
  await ensureLoggedIn();
  const make = await findManufacturer(manufacturer);
  const modelObj = await findModel(make.manufacturer_id, model);
  const engineObj = await findEngine(make.manufacturer_id, modelObj.model_id, engine);

  if (!engineObj.mid) throw new Error('No se pudo obtener el identificador del vehículo (mid)');

  console.log(`Vehículo: ${make.manufacturer} ${modelObj.model} ${modelObj.subbody} → mid: ${engineObj.mid}`);
  return await getOilInfoByCode(engineObj.mid);
}

async function getOilInfoByCode(vehicleCode) {
  await ensureLoggedIn();
  const page = await getPage();

  const oilUrl = `${HOME_URL}/w2/engine-oil/${vehicleCode}`;
  await page.goto(oilUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  if (page.url().includes('login')) {
    isLoggedIn = false;
    await login();
    await page.goto(oilUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
  }

  return await extractOilData(page, vehicleCode);
}

async function extractOilData(page, vehicleCode) {
  return await page.evaluate((code) => {
    const allText = document.body.innerText;
    const result = {
      vehiculo: {
        codigo_vehiculo: code,
        descripcion: null
      },
      capacidad_llenado: null,
      nota_capacidad: null,
      aceites: [],
      url: window.location.href
    };

    // Descripción del vehículo desde el encabezado de página
    const h1 = document.querySelector('h1');
    if (h1 && h1.innerText?.trim()) result.vehiculo.descripcion = h1.innerText.trim();

    // Encabezado con fabricante/modelo/motor
    const breadcrumb = Array.from(document.querySelectorAll('h2, .breadcrumb, [class*="header"] span')).map(el => el.innerText?.trim()).filter(t => t && t.length < 100);
    if (breadcrumb.length > 0) result.vehiculo.descripcion = breadcrumb[0];

    // Capacidad de llenado
    const capMatch = allText.match(/(\d+[,.]?\d*)\s*(litros?|liters?|L\b)/i);
    if (capMatch) {
      result.capacidad_llenado = `${capMatch[1].replace(',', '.')} ${capMatch[2]}`;
    }

    // Nota de capacidad
    const notaMatch = allText.match(/CAPACIDAD DE LLENADO[\s\S]{0,300}?(Motor[^\n]{0,80})/i);
    if (notaMatch) result.nota_capacidad = notaMatch[1].trim();

    // Tabla de aceites
    document.querySelectorAll('table').forEach(table => {
      const headers = Array.from(table.querySelectorAll('th')).map(th => th.innerText.trim()).filter(Boolean);
      const rows = Array.from(table.querySelectorAll('tbody tr, tr')).map(row => {
        const cells = Array.from(row.querySelectorAll('td'));
        if (cells.length === 0) return null;
        if (headers.length > 0) {
          const obj = {};
          cells.forEach((c, i) => { obj[headers[i] || `col${i}`] = c.innerText.trim(); });
          return obj;
        }
        return cells.map(c => c.innerText.trim());
      }).filter(Boolean);

      if (rows.length > 0) result.aceites.push(...rows);
    });

    return result;
  }, vehicleCode);
}

async function closeBrowser() {
  if (browserInstance) {
    // Sin esto, Autodata sigue considerando la sesión activa tras cerrar el
    // navegador (no hay logout implícito), y el próximo login choca con
    // "Sesión activa en otro dispositivo".
    if (isLoggedIn && pageInstance && !pageInstance.isClosed()) {
      await pageInstance.goto(`${HOME_URL}/user/logout`, { waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
    }
    await browserInstance.close();
    browserInstance = null;
    contextInstance = null;
    pageInstance = null;
    isLoggedIn = false;
    apiVersion = null;
  }
}

module.exports = {
  login: () => runExclusive(login),
  getManufacturers: () => runExclusive(getManufacturers),
  getModels: (manufacturer) => runExclusive(() => getModels(manufacturer)),
  getEngines: (manufacturer, model) => runExclusive(() => getEngines(manufacturer, model)),
  getOilInfo: (manufacturer, model, engine) => runExclusive(() => getOilInfo(manufacturer, model, engine)),
  getOilInfoByCode: (vehicleCode) => runExclusive(() => getOilInfoByCode(vehicleCode)),
  closeBrowser: () => runExclusive(closeBrowser)
};
