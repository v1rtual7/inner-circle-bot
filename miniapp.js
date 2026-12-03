// =====================================================================
//  Mini-app Telegram "Envoyer un contrat"
//  Petit serveur HTTPS (via Railway) qui sert le formulaire et reçoit les contrats.
//  Chaque requête est vérifiée avec la signature Telegram (initData) : impossible
//  d'envoyer un contrat sans passer par Telegram.
// =====================================================================
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PAGE = path.join(__dirname, 'miniapp', 'contrat.html');
const TAILLE_MAX = 60 * 1024 * 1024; // 6 fichiers de 8 Mo en base64 + texte

// Vérifie la signature Telegram du formulaire (doc : "Validating data received via the Mini App")
function verifierInitData(initData, token) {
  if (!initData || typeof initData !== 'string') return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash');
  if (!hash) return null;
  p.delete('hash');
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => k + '=' + v).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const calcule = crypto.createHmac('sha256', secret).update(dcs).digest('hex');
  if (calcule.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calcule), Buffer.from(hash))) return null;
  const date = parseInt(p.get('auth_date') || '0', 10);
  if (!date || Date.now() / 1000 - date > 24 * 3600) return null;
  let user = null;
  try { user = JSON.parse(p.get('user')); } catch (e) {}
  if (!user || !user.id) return null;
  return { user, startParam: p.get('start_param') || '' };
}

// startapp=c_m4370457594 -> { mode: 'c', groupId: '-4370457594' }
function lireParam(sp) {
  const m = String(sp || '').match(/^([cs])(?:_([mp])(\d+))?$/);
  if (!m) return { mode: null, groupId: null };
  return { mode: m[1], groupId: m[3] ? (m[2] === 'm' ? '-' : '') + m[3] : null };
}
function encoderGroupe(id) {
  const s = String(id);
  return s.startsWith('-') ? 'm' + s.slice(1) : 'p' + s;
}

function lireCorps(req) {
  return new Promise((ok, ko) => {
    const morceaux = []; let taille = 0;
    req.on('data', c => {
      taille += c.length;
      if (taille > TAILLE_MAX) { ko(new Error('Fichiers trop lourds')); req.destroy(); return; }
      morceaux.push(c);
    });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(morceaux).toString('utf8') || '{}')); } catch (e) { ko(new Error('Données illisibles')); } });
    req.on('error', ko);
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

/**
 * options :
 *  - token          : token du bot
 *  - trouver(ctx)   : (ctx = {user, mode, groupId}) -> { demo, key } ou null
 *  - recevoir(...)  : (demo, key, contrat, fichiers) -> Promise
 *  - parts          : { standard, speciale }
 */
function demarrerMiniApp(options) {
  const port = parseInt(process.env.PORT || '3000', 10);
  const serveur = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/contrat')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return fs.createReadStream(PAGE).pipe(res);
      }
      if (req.method === 'GET' && url.pathname === '/sante') return json(res, 200, { ok: true });

      if (req.method === 'POST' && (url.pathname === '/api/contexte' || url.pathname === '/api/contrat')) {
        const corps = await lireCorps(req);
        const verif = verifierInitData(corps.initData, options.token);
        if (!verif) return json(res, 401, { ok: false, erreur: 'Session Telegram invalide ou expirée. Ferme et rouvre le formulaire.' });
        const param = lireParam(verif.startParam);
        const ctx = { user: verif.user, mode: param.mode || (corps.mode === 's' ? 's' : 'c'), groupId: param.groupId };
        const trouve = options.trouver(ctx);
        if (!trouve) return json(res, 403, { ok: false, erreur: 'Ce formulaire est réservé aux démarcheurs Inner Circle. Ouvre-le depuis ton groupe.' });
        const { demo, key } = trouve;

        if (url.pathname === '/api/contexte') {
          return json(res, 200, { ok: true, nom: demo.name, cle: key.slice(0, 7) + '••••' + key.slice(-2), mode: ctx.mode, partStandard: options.parts.standard, partSpeciale: options.parts.speciale });
        }

        // ---- envoi du contrat ----
        const special = corps.mode === 's';
        const c = {
          pseudoCelsius: clip(corps.pseudoCelsius, 80),
          emailCelsius: clip(corps.emailCelsius, 120),
          telegram: '@' + clip(corps.telegram, 64).replace(/^@+/, '').replace(/\s/g, ''),
          reseaux: clip(corps.reseaux, 800),
          pays: clip(corps.pays, 120),
          typeProfil: clip(corps.typeProfil, 30),
          cpa: clip(corps.cpa, 20),
          revshare: clip(corps.revshare, 20),
          autres: clip(corps.autres, 600),
          stats: clip(corps.stats, 600),
          anciennes: clip(corps.anciennes, 400),
          pourquoi: clip(corps.pourquoi, 600),
          isSpecial: special
        };
        const manque = [];
        if (!c.pseudoCelsius) manque.push('pseudo Celsius Partner');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.emailCelsius)) manque.push('email Celsius Partner valide');
        if (c.telegram.length < 3) manque.push('Telegram');
        if (!c.reseaux) manque.push('réseaux sociaux');
        if (!c.pays) manque.push('pays et langue');
        if (!c.typeProfil) manque.push('type de profil');
        if (!c.cpa) manque.push('CPA');
        if (!c.revshare) manque.push('RevShare');
        if (special && !c.anciennes) manque.push('anciennes conditions');
        if (special && !c.stats) manque.push('statistiques');
        if (special && !c.pourquoi) manque.push('pourquoi il vaut plus');
        if (manque.length) return json(res, 400, { ok: false, erreur: 'Il manque : ' + manque.join(', ') });

        const n = (v) => { const m = String(v).replace(',', '.').match(/\d+(\.\d+)?/); return m ? parseFloat(m[0]) : 0; };
        const part = special ? options.parts.speciale : options.parts.standard;
        if (!special && (n(c.cpa) + part > 80 || n(c.revshare) > 40)) {
          return json(res, 400, { ok: false, erreur: 'Ça dépasse 80 € CPA + 40 % RevShare : passe par une demande spéciale.' });
        }
        c.partDemarcheur = part;

        const fichiers = (Array.isArray(corps.fichiers) ? corps.fichiers : []).slice(0, 6).map(f => ({
          nom: clip(f.nom, 120).replace(/[\\/:*?"<>|]/g, '_') || 'fichier',
          type: clip(f.type, 80),
          buffer: Buffer.from(String(f.data || ''), 'base64')
        })).filter(f => f.buffer.length > 0 && f.buffer.length <= 8 * 1024 * 1024);

        await options.recevoir(demo, key, c, fichiers);
        return json(res, 200, { ok: true });
      }
      json(res, 404, { ok: false, erreur: 'introuvable' });
    } catch (e) {
      console.error('[MINIAPP]', e.message);
      json(res, 500, { ok: false, erreur: e.message || 'Erreur serveur' });
    }
  });
  serveur.listen(port, () => console.log('[MINIAPP] formulaire en ligne sur le port ' + port));
  return serveur;
}

module.exports = { demarrerMiniApp, encoderGroupe, verifierInitData, lireParam };
