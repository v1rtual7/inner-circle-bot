const TelegramBot = require('node-telegram-bot-api');
const config = require('./config');
const msg = require('./messages');
const fs = require('fs');
const { demarrerMiniApp, encoderGroupe } = require('./miniapp');

const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });

const db = { demarcheurs: new Map(), pending: new Map(), contrats: [], reglages: {} };
// Volume Railway (si present) : la base survit aux mises a jour
const DB_FILE = (process.env.RAILWAY_VOLUME_MOUNT_PATH || __dirname) + '/db.json';

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify({ demarcheurs: Object.fromEntries(db.demarcheurs), pending: Object.fromEntries(db.pending), contrats: db.contrats, reglages: db.reglages }, null, 2));
}

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (data.demarcheurs) for (const [k, v] of Object.entries(data.demarcheurs)) db.demarcheurs.set(k, v);
      if (data.pending) for (const [k, v] of Object.entries(data.pending)) db.pending.set(k, v);
      if (data.contrats) db.contrats = data.contrats;
      if (data.reglages) db.reglages = data.reglages;
    }
  } catch (e) {}
}
loadDB();

// === Mini-app : adresse publique (Railway) + nom du bot ===
const APP_URL = (process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : '')).replace(/\/$/, '');
let BOT_USERNAME = process.env.BOT_USERNAME || '';
bot.getMe().then(me => { BOT_USERNAME = me.username; console.log('[MINIAPP] bot @' + me.username + (APP_URL ? ' | formulaire : ' + APP_URL : ' | PUBLIC_URL absent : anciens modeles utilises')); }).catch(() => {});
// Bouton qui ouvre le formulaire. Groupe : lien t.me/bot?startapp (Mini App principale). Prive : bouton web_app.
function boutonApp(chat) {
  if (!APP_URL) return null;
  return (mode) => {
    if (chat.type === 'private') return { web_app: { url: APP_URL + '/contrat?mode=' + mode } };
    if (!BOT_USERNAME) return null;
    return { url: 'https://t.me/' + BOT_USERNAME + '?startapp=' + mode + '_' + encoderGroupe(chat.id) };
  };
}

bot.setMyCommands([
  { command: 'start', description: 'Demarrer le bot' },
  { command: 'key', description: 'Activer ta cle d acces' }
]);

// === /start ===
bot.onText(/\/start/, async (m) => {
  if (m.chat.type !== 'private') return;
  let isReg = false;
  for (const [k, d] of db.demarcheurs) { if (d.tgId === m.from.id) { isReg = true; break; } }

  if (isReg) {
    bot.sendMessage(m.chat.id,
      '<b>INNER CIRCLE</b>\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
      '\ud83d\udc4b Content de te revoir, <b>' + m.from.first_name + '</b> !\n\n' +
      '\u2705 Ton espace demarcheur est <b>actif</b>.\n\n' +
      '\ud83d\udce2 Tes commandes et contrats sont dans\nton <b>groupe dedie</b>.\n\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501',
      { parse_mode: 'HTML' });
  } else {
    bot.sendMessage(m.chat.id,
      '<b>\ud83c\udf1f INNER CIRCLE</b>\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
      'Bienvenue <b>' + m.from.first_name + '</b>.\n\n' +
      '\ud83d\udcbc Tu es ici pour devenir <b>apporteur d\'affaires</b>\net toucher des commissions sur chaque deal.\n\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
      '\ud83d\udd11 <b>Pour activer ton espace :</b>\n\n' +
      '<code>/key TA-CLE</code>\n\n' +
      '<i>Exemple : /key IC-DEM-2B8C4E1F</i>\n\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n' +
      '\u2753 Pas de cle ? Contacte @' + config.ADMIN_USERNAME,
      { parse_mode: 'HTML' });
  }
});

// === /key ===
bot.onText(/\/key\s+(IC-DEM-[A-Z0-9]{8})/i, async (m, match) => {
  if (m.chat.type !== 'private') return;
  const userId = m.from.id;
  const username = m.from.username || '';
  const firstName = m.from.first_name || username || 'Demarcheur';
  const key = match[1].trim().toUpperCase();

  if (db.demarcheurs.has(key)) {
    const ex = db.demarcheurs.get(key);
    bot.sendMessage(m.chat.id, ex.tgId === userId ? '\u2705 Tu es deja enregistre avec cette cle.' : '\u274c Cette cle est deja utilisee.');
    return;
  }
  if (db.pending.has(key)) { bot.sendMessage(m.chat.id, '\u23f3 Ta demande est deja en cours de validation. Patiente.'); return; }

  db.pending.set(key, { name: firstName, tgUsername: username, tgId: userId, key: key, requestedAt: new Date().toISOString() });
  saveDB();

  bot.sendMessage(m.chat.id,
    '<b>\ud83c\udf1f INNER CIRCLE</b>\n' +
    '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
    '\u2705 <b>Cle recue !</b>\n\n' +
    '\ud83d\udce8 Ta demande d\'acces a ete envoyee.\n' +
    '\u23f3 Un responsable va la valider sous peu.\n\n' +
    '\ud83d\udd14 Tu recevras un message ici des que\nton espace sera pret.\n\n' +
    '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501',
    { parse_mode: 'HTML' });

  // Message admin
  bot.sendMessage(config.ADMIN_ID,
    '<b>\ud83d\udce5 NOUVELLE DEMANDE D\'ACCES</b>\n' +
    '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
    '\ud83d\udc64 <b>Nom :</b> ' + firstName + '\n' +
    '\ud83d\udcf1 <b>Username :</b> @' + (username || 'aucun') + '\n' +
    '\ud83c\udd94 <b>ID :</b> <code>' + userId + '</code>\n' +
    '\ud83d\udd11 <b>Cle :</b> <code>' + key + '</code>\n' +
    '\ud83d\udcc5 <b>Date :</b> ' + new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) + '\n\n' +
    '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
    '<i>\u2794 Cree le groupe avec le demarcheur + le bot\n\u2794 Fais /link ' + key + ' dans le groupe\n\u2794 Puis clique Valider</i>',
    { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '\u2705 Valider', callback_data: 'approve_' + key }, { text: '\u274c Refuser', callback_data: 'reject_' + key }]] } });
});

bot.onText(/^\/key$/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id, '\ud83d\udd11 Envoie ta cle apres /key\n\n<i>Exemple : /key IC-DEM-2B8C4E1F</i>', { parse_mode: 'HTML' });
});

// === Callbacks ===
bot.on('callback_query', async (query) => {
  const data = query.data;
  const chatId = query.message.chat.id;

  // Boutons Recu / Verifie / Valide / Refuse sous la fiche envoyee a Zak
  let st;
  if ((st = data.match(/^st_(\d+)_(recu|verifie|valide|refuse)$/))) {
    if (query.from.id !== config.ADMIN_ID) { bot.answerCallbackQuery(query.id, { text: 'Réservé à Zak.' }); return; }
    const contrat = db.contrats.find(c => String(c.id) === st[1]);
    if (!contrat) { bot.answerCallbackQuery(query.id, { text: 'Contrat introuvable.' }); return; }
    const ok = await relaiStatut(contrat, st[2]);
    try { await bot.editMessageReplyMarkup(msg.clavierZak(contrat.id, contrat.status), { chat_id: chatId, message_id: query.message.message_id }); } catch (e) {}
    bot.answerCallbackQuery(query.id, { text: ok ? 'Démarcheur prévenu ✔' : 'Déjà fait.' });
    return;
  }

  if (data.startsWith('approve_')) {
    const key = data.replace('approve_', '');
    const pending = db.pending.get(key);
    if (!pending) { bot.answerCallbackQuery(query.id, { text: 'Introuvable.' }); return; }

    db.demarcheurs.set(key, { name: pending.name, tgUsername: pending.tgUsername, tgId: pending.tgId, key: key, groupId: null, createdAt: new Date().toISOString() });
    db.pending.delete(key);
    saveDB();

    bot.editMessageText(
      '\u2705 <b>VALIDE</b>\n\n' +
      '\ud83d\udc64 ' + pending.name + '\n\ud83d\udd11 ' + key,
      { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'HTML' });

    bot.sendMessage(pending.tgId,
      '<b>\ud83c\udf1f INNER CIRCLE</b>\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
      '\ud83c\udf89 <b>Acces valide !</b>\n\n' +
      '\u2705 Ton espace demarcheur est maintenant <b>actif</b>.\n\n' +
      '\ud83d\udc49 Tu as ete ajoute a un <b>groupe dedie</b> ou tu trouveras toutes tes commandes et ou tu pourras envoyer tes contrats.\n\n' +
      '\ud83d\ude80 <b>Rends-toi dans le groupe pour commencer !</b>\n\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501',
      { parse_mode: 'HTML' });
    bot.answerCallbackQuery(query.id, { text: 'Valide !' });
    return;
  }

  if (data.startsWith('reject_')) {
    const key = data.replace('reject_', '');
    const pending = db.pending.get(key);
    if (!pending) { bot.answerCallbackQuery(query.id, { text: 'Introuvable.' }); return; }
    db.pending.delete(key); saveDB();
    bot.editMessageText('\u274c <b>REFUSE</b> \u2014 ' + pending.name + ' (' + key + ')', { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'HTML' });
    bot.sendMessage(pending.tgId,
      '<b>\ud83c\udf1f INNER CIRCLE</b>\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\n\n' +
      '\u274c Ta demande d\'acces n\'a pas ete approuvee.\n\n' +
      '\u2753 Contacte @' + config.ADMIN_USERNAME + ' pour plus d\'infos.\n\n' +
      '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501',
      { parse_mode: 'HTML' });
    bot.answerCallbackQuery(query.id, { text: 'Refuse.' });
    return;
  }

  // Boutons du groupe
  if (data === 'menu') {
    let demo = null;
    for (const [k, d] of db.demarcheurs) { if (d.groupId && d.groupId.toString() === chatId.toString()) { demo = d; break; } }
    const name = demo ? demo.name : (query.from.first_name || '');
    await bot.sendMessage(chatId, msg.welcomeMessage(name), { parse_mode: 'HTML', reply_markup: msg.welcomeKeyboard(boutonApp(query.message.chat), config.SITE_URL) });
    bot.answerCallbackQuery(query.id);
    return;
  }
  let text = '';
  switch (data) {
    case 'remuneration': text = msg.remunerationMessage(); break;
    case 'inscription': text = msg.inscriptionMessage(); break;
    case 'apres_envoi': text = msg.apresEnvoiMessage(); break;
    case 'aide': text = msg.aideMessage(); break;
    case 'contrat_message': text = msg.contratMessageTemplate(); break;
    case 'demande_message': text = msg.demandeSpecialeTemplate(); break;
    default: text = 'Section inconnue.';
  }
  try { await bot.sendMessage(chatId, text, { parse_mode: 'HTML', reply_markup: msg.backKeyboard(), disable_web_page_preview: true }); }
  catch (e) { console.error('[MENU]', e.message); await bot.sendMessage(chatId, text.replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&'), { reply_markup: msg.backKeyboard() }); }
  bot.answerCallbackQuery(query.id);
});

// === /link ===
bot.onText(/\/link\s+(IC-DEM-[A-Z0-9]{8})/i, async (m, match) => {
  if (m.chat.type === 'private' || m.from.id !== config.ADMIN_ID) return;
  const key = match[1].toUpperCase();
  const demo = db.demarcheurs.get(key);
  if (!demo) { bot.sendMessage(m.chat.id, '\u274c Cle ' + key + ' non trouvee.'); return; }
  demo.groupId = m.chat.id;
  saveDB();
  bot.sendMessage(m.chat.id, msg.welcomeMessage(demo.name), { parse_mode: 'HTML', reply_markup: msg.welcomeKeyboard(boutonApp(m.chat), config.SITE_URL) });
  bot.sendMessage(m.chat.id, '\u2705 Groupe lie a <b>' + demo.name + '</b> (<code>' + key + '</code>)', { parse_mode: 'HTML' });
});

// === /menu (commande cachee : absente du menu Telegram) ===
bot.onText(/^\/menu(@\w+)?$/i, async (m) => {
  const isAdmin = m.from.id === config.ADMIN_ID;
  let demo = null;
  for (const [k, d] of db.demarcheurs) {
    if (m.chat.type === 'private' ? d.tgId === m.from.id : (d.groupId && d.groupId.toString() === m.chat.id.toString())) { demo = d; break; }
  }
  if (!demo && !isAdmin) return;
  if (m.chat.type !== 'private') { try { await bot.deleteMessage(m.chat.id, m.message_id); } catch (e) {} }
  const name = demo ? demo.name : (m.from.first_name || 'Zak');
  bot.sendMessage(m.chat.id, msg.welcomeMessage(name), { parse_mode: 'HTML', reply_markup: msg.welcomeKeyboard(boutonApp(m.chat), config.SITE_URL) });
});

// === Detection contrat ===
bot.on('message', async (m) => {
  if (m.chat.type === 'private') return;
  if (!m.text || m.text.startsWith('/')) return;
  if (config.AGENCE_ZAC_ID && m.chat.id.toString() === config.AGENCE_ZAC_ID.toString()) return;
  const text = m.text;
  if (!text.includes('Influenceur') || !text.includes('Telegram personnel') || !text.includes('CPA')) return;

  let demoKey = null, demo = null;
  for (const [k, d] of db.demarcheurs) { if (d.groupId && d.groupId.toString() === m.chat.id.toString()) { demoKey = k; demo = d; break; } }
  if (!demo) return;

  const isSpecial = text.toUpperCase().includes('DEMANDE SPECIALE');
  const lines = text.split('\n').map(l => l.trim());
  const nrm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const gv = (p) => { const l = lines.find(x => nrm(x).startsWith(nrm(p))); return l ? l.split(':').slice(1).join(':').trim() : ''; };
  const cd = { telegram: gv('Telegram personnel'), emailCelsius: gv('Email Celsius') || gv('Pseudo Celsius'), reseaux: gv('Reseaux sociaux'), pays: gv('Pays et langue'), cpa: gv('CPA'), revshare: gv('RevShare'), isSpecial: isSpecial };

  if (!cd.telegram) { bot.sendMessage(m.chat.id, '\u26a0\ufe0f Il manque le <b>Telegram</b> de l\'influenceur.', { reply_to_message_id: m.message_id, parse_mode: 'HTML' }); return; }

  db.contrats.push({ id: Date.now(), demarcheurKey: demoKey, demarcheurName: demo.name, data: cd, status: 'envoye', groupId: m.chat.id, msgId: m.message_id, createdAt: new Date().toISOString() });
  saveDB();

  bot.sendMessage(m.chat.id,
    '\u2705 <b>Contrat detecte et envoye en validation</b>\n\n' +
    '\ud83d\udc64 Influenceur : <b>' + cd.telegram + '</b>\n' +
    '\ud83d\udcb0 Type : <b>' + (isSpecial ? 'Demande speciale (CPA 5\u20ac)' : 'Standard (CPA 10\u20ac)') + '</b>\n\n' +
    '<i>Tu seras notifie a chaque etape.</i>',
    { reply_to_message_id: m.message_id, parse_mode: 'HTML' });

  cd.partDemarcheur = isSpecial ? config.CPA_DEMARCHEUR_SPECIAL : config.CPA_DEMARCHEUR_STANDARD;
  await envoyerAZak(db.contrats[db.contrats.length - 1], demo, []);
});

// === Mini-app : contrat recu depuis le formulaire ===
// Groupe "contrats" (Zak + le bot) : recoit tous les contrats de tous les demarcheurs.
// Defini avec /contrats_ici dans le groupe, ou la variable CONTRATS_GROUP_ID. Sinon : en prive a Zak.
function groupeContrats() { return db.reglages.contratsGroupId || process.env.CONTRATS_GROUP_ID || config.ADMIN_ID; }
async function envoyerAZak(contrat, demo, fichiers) {
  const dest = groupeContrats();
  try {
    const pied = contrat.test ? '\n🧪 <b>TEST</b> : fiche d’essai, le Passeur ne l’envoie pas à JamBot.' : '\nRéf : <code>#C' + contrat.id + '</code>';
    const fiche = await bot.sendMessage(dest, msg.carteZak(contrat.data, demo) + pied, { parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: msg.clavierZak(contrat.id, contrat.status) });
    contrat.fiche = { chat: fiche.chat.id, id: fiche.message_id };
    saveDB();
    for (const f of fichiers || []) {
      await bot.sendDocument(dest, f.buffer, { caption: 'Pièce jointe · ' + contrat.data.telegram + ' · #C' + contrat.id }, { filename: f.nom, contentType: f.type || 'application/octet-stream' });
    }
  } catch (e) {
    console.error('[CONTRATS]', e.message);
    if (dest !== config.ADMIN_ID) { try { await bot.sendMessage(config.ADMIN_ID, '⚠️ Impossible de poster dans le groupe contrats (' + e.message + '). Fiche envoyée ici.'); await bot.sendMessage(config.ADMIN_ID, msg.carteZak(contrat.data, demo), { parse_mode: 'HTML', reply_markup: msg.clavierZak(contrat.id, contrat.status) }); } catch (_) {} }
  }
}

// /statut C123 valide : envoye par le script de Mon Monde (compte de Zak) quand JamBot repond.
bot.onText(/^\/statut(?:@\w+)?\s+#?C(\d+)\s+(recu|verifie|valide|refuse)\b/i, async (m, match) => {
  if (m.from.id !== config.ADMIN_ID) return;
  const contrat = db.contrats.find(c => String(c.id) === match[1]);
  if (!contrat) { bot.sendMessage(m.chat.id, '❓ Contrat #C' + match[1] + ' introuvable (le bot a peut-être redémarré).'); return; }
  const ok = await relaiStatut(contrat, match[2].toLowerCase());
  if (contrat.fiche) { try { await bot.editMessageReplyMarkup(msg.clavierZak(contrat.id, contrat.status), { chat_id: contrat.fiche.chat, message_id: contrat.fiche.id }); } catch (e) {} }
  if (ok) { try { await bot.sendMessage(m.chat.id, '✔ Démarcheur prévenu : ' + match[2].toLowerCase() + ' (#C' + match[1] + ')', { reply_to_message_id: m.message_id }); } catch (e) {} }
});

// /contrats_ici : a taper par Zak dans le groupe qui doit recevoir tous les contrats
bot.onText(/^\/contrats_ici(@\w+)?$/i, async (m) => {
  if (m.from.id !== config.ADMIN_ID || m.chat.type === 'private') return;
  db.reglages.contratsGroupId = m.chat.id;
  saveDB();
  bot.sendMessage(m.chat.id, '✅ <b>Groupe contrats activé</b>\nTous les contrats de tous les démarcheurs arriveront ici, avec le nom du démarcheur et les boutons de statut.\n\nID du groupe : <code>' + m.chat.id + '</code>', { parse_mode: 'HTML' });
});

function trouverDemarcheur(ctx) {
  const uid = ctx.user.id;
  for (const [k, d] of db.demarcheurs) {
    if (ctx.groupId && d.groupId && d.groupId.toString() === ctx.groupId && (d.tgId === uid || uid === config.ADMIN_ID)) return { demo: d, key: k };
  }
  if (!ctx.groupId) for (const [k, d] of db.demarcheurs) if (d.tgId === uid) return { demo: d, key: k };
  // Zak peut toujours ouvrir le formulaire pour tester : fiche marquee TEST, jamais envoyee a JamBot
  if (uid === config.ADMIN_ID) return { demo: { name: 'Zak (test)', tgUsername: config.ADMIN_USERNAME, tgId: uid, groupId: ctx.groupId ? Number(ctx.groupId) : config.ADMIN_ID, test: true }, key: 'IC-TEST-ZAK0' };
  return null;
}

async function recevoirContrat(demo, key, cd, fichiers) {
  if (!demo.groupId) throw new Error('Ton groupe n’est pas encore activé. Contacte Zak.');
  cd.nbFichiers = fichiers.length;
  const contrat = { id: Date.now(), demarcheurKey: key, demarcheurName: demo.name, data: cd, status: 'envoye', groupId: demo.groupId, msgId: null, source: 'miniapp', test: !!demo.test, createdAt: new Date().toISOString() };
  const envoye = await bot.sendMessage(demo.groupId, msg.recapGroupe(cd), { parse_mode: 'HTML', disable_web_page_preview: true });
  contrat.msgId = envoye.message_id;
  db.contrats.push(contrat);
  saveDB();
  await envoyerAZak(contrat, demo, fichiers);
}

if (APP_URL || process.env.PORT) {
  demarrerMiniApp({
    token: config.BOT_TOKEN,
    trouver: trouverDemarcheur,
    recevoir: recevoirContrat,
    parts: { standard: config.CPA_DEMARCHEUR_STANDARD, speciale: config.CPA_DEMARCHEUR_SPECIAL }
  });
}

// === Relai agence-ZAC ===
// Messages du bot Celsius (avec ou sans accents) :
//   "Contrat de [pseudo] reçu : il part en validation..."
//   "Contrat de [pseudo] vérifié : envoyé à Celsius..."
//   "CONTRAT VALIDÉ : [pseudo]"
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const handle = (s) => plain(s).replace(/^@/, '').trim();
bot.on('message', async (m) => {
  if (!config.AGENCE_ZAC_ID || m.chat.id.toString() !== config.AGENCE_ZAC_ID.toString() || !m.text) return;
  const n = plain(m.text);
  let pseudo = null, st = null, x;
  if ((x = n.match(/contrat valide\s*:?\s*(@?[\w.]+)/))) { pseudo = x[1]; st = 'valide'; }
  else if ((x = n.match(/contrat de\s+(@?[\w.]+)\s+verifie/))) { pseudo = x[1]; st = 'verifie'; }
  else if ((x = n.match(/contrat de\s+(@?[\w.]+)\s+recu/))) { pseudo = x[1]; st = 'recu'; }
  if (!pseudo || !st) return;
  const p = handle(pseudo);
  const correspond = (v) => v && (handle(v) === p || handle(v).includes(p));
  const contrat = [...db.contrats].reverse().find(c => c.data && (correspond(c.data.telegram) || correspond(c.data.pseudoCelsius)));
  if (!contrat) { console.log('[RELAI] contrat introuvable pour', pseudo); return; }
  await relaiStatut(contrat, st);
});

// Previent le demarcheur dans son groupe (en reponse a son contrat). Renvoie false si deja fait.
const STATUT_APRES = { recu: 'en validation', verifie: 'verifie', valide: 'valide', refuse: 'refuse' };
async function relaiStatut(contrat, st) {
  if (contrat.status === STATUT_APRES[st]) return false;
  const demo = db.demarcheurs.get(contrat.demarcheurKey);
  if (!demo || !demo.groupId) return false;
  const shown = contrat.data.telegram;
  const opts = { parse_mode: 'HTML' };
  if (contrat.msgId) { opts.reply_to_message_id = contrat.msgId; opts.allow_sending_without_reply = true; }
  if (st === 'recu') await bot.sendMessage(demo.groupId, msg.contratRecuMessage(shown), opts);
  else if (st === 'verifie') await bot.sendMessage(demo.groupId, msg.contratVerifieMessage(shown), opts);
  else if (st === 'valide') { contrat.valideAt = Date.now(); await bot.sendMessage(demo.groupId, msg.contratValideMessage(shown), opts); await bot.sendMessage(demo.groupId, msg.messagePourProfil()); }
  else if (st === 'refuse') await bot.sendMessage(demo.groupId, msg.contratRefuseMessage(shown), opts);
  contrat.status = STATUT_APRES[st];
  saveDB();
  return true;
}

// === Admin ===
bot.onText(/\/reset/, async (m) => { if (m.from.id !== config.ADMIN_ID) return; db.demarcheurs.clear(); db.pending.clear(); db.contrats = []; saveDB(); bot.sendMessage(m.chat.id, '\ud83d\uddd1 Base videe.'); });
bot.onText(/\/removekey (.+)/, async (m, match) => { if (m.from.id !== config.ADMIN_ID) return; const k = match[1].trim().toUpperCase(); db.demarcheurs.delete(k); db.pending.delete(k); saveDB(); bot.sendMessage(m.chat.id, '\u2705 ' + k + ' supprime.'); });
bot.onText(/^\/stats$/, async (m) => {
  if (m.from.id !== config.ADMIN_ID) return;
  bot.sendMessage(m.chat.id,
    '\ud83d\udcca <b>Stats Inner Circle</b>\n\n' +
    '\ud83d\udc65 Demarcheurs : <b>' + db.demarcheurs.size + '</b>\n' +
    '\u23f3 En attente : <b>' + db.pending.size + '</b>\n' +
    '\ud83d\udcc4 Contrats : <b>' + db.contrats.length + '</b>\n' +
    '\u2705 Valides : <b>' + db.contrats.filter(c => c.status === 'valide').length + '</b>',
    { parse_mode: 'HTML' });
});
bot.onText(/^\/list$/, async (m) => {
  if (m.from.id !== config.ADMIN_ID) return;
  let t = '\ud83d\udc65 <b>Demarcheurs</b>\n\n';
  for (const [k, d] of db.demarcheurs) t += (d.groupId ? '\u2705' : '\u26a0\ufe0f') + ' ' + d.name + ' @' + (d.tgUsername || '?') + ' \u2014 <code>' + k + '</code>\n';
  if (!db.demarcheurs.size) t += '<i>Aucun demarcheur.</i>';
  if (db.pending.size) {
    t += '\n\u23f3 <b>En attente</b>\n\n';
    for (const [k, p] of db.pending) t += '\ud83d\udd34 ' + p.name + ' @' + (p.tgUsername || '?') + ' \u2014 <code>' + k + '</code>\n';
  }
  bot.sendMessage(m.chat.id, t, { parse_mode: 'HTML' });
});
bot.onText(/\/broadcast (.+)/, async (m, match) => { if (m.from.id !== config.ADMIN_ID) return; let s = 0; for (const [k, d] of db.demarcheurs) { try { await bot.sendMessage(d.tgId, '\ud83d\udce2 <b>Inner Circle</b>\n\n' + match[1], { parse_mode: 'HTML' }); s++; } catch (e) {} } bot.sendMessage(m.chat.id, '\u2705 Envoye a <b>' + s + '</b> demarcheur(s).', { parse_mode: 'HTML' }); });

// === Espace demarcheur : commandes /formation, /scripts... + rappels automatiques ===
require('./espace')({ bot, db, saveDB, config, msg, boutonApp });

console.log('Inner Circle Bot OK | ' + db.demarcheurs.size + ' demarcheurs | ' + db.pending.size + ' pending');
