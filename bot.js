const TelegramBot = require('node-telegram-bot-api');
const config = require('./config');
const msg = require('./messages');
const fs = require('fs');

const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });

const db = { demarcheurs: new Map(), pending: new Map(), contrats: [] };
const DB_FILE = __dirname + '/db.json';

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify({ demarcheurs: Object.fromEntries(db.demarcheurs), pending: Object.fromEntries(db.pending), contrats: db.contrats }, null, 2));
}

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (data.demarcheurs) for (const [k, v] of Object.entries(data.demarcheurs)) db.demarcheurs.set(k, v);
      if (data.pending) for (const [k, v] of Object.entries(data.pending)) db.pending.set(k, v);
      if (data.contrats) db.contrats = data.contrats;
    }
  } catch (e) {}
}
loadDB();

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
    await bot.sendMessage(chatId, msg.welcomeMessage(name), { parse_mode: 'HTML', reply_markup: msg.welcomeKeyboard() });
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
  bot.sendMessage(m.chat.id, msg.welcomeMessage(demo.name), { parse_mode: 'HTML', reply_markup: msg.welcomeKeyboard() });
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
  bot.sendMessage(m.chat.id, msg.welcomeMessage(name), { parse_mode: 'HTML', reply_markup: msg.welcomeKeyboard() });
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

  db.contrats.push({ id: Date.now(), demarcheurKey: demoKey, demarcheurName: demo.name, data: cd, status: 'envoye', groupId: m.chat.id, createdAt: new Date().toISOString() });
  saveDB();

  bot.sendMessage(m.chat.id,
    '\u2705 <b>Contrat detecte et envoye en validation</b>\n\n' +
    '\ud83d\udc64 Influenceur : <b>' + cd.telegram + '</b>\n' +
    '\ud83d\udcb0 Type : <b>' + (isSpecial ? 'Demande speciale (CPA 5\u20ac)' : 'Standard (CPA 10\u20ac)') + '</b>\n\n' +
    '<i>Tu seras notifie a chaque etape.</i>',
    { reply_to_message_id: m.message_id, parse_mode: 'HTML' });

  if (config.AGENCE_ZAC_ID) {
    const formatted = msg.formatContractForAgence(cd, demo.tgUsername, '');
    try { await bot.sendMessage(config.AGENCE_ZAC_ID, '\ud83d\udce5 <b>Nouveau contrat de ' + demo.name + '</b> @' + (demo.tgUsername || '') + '\nCle : <code>' + demoKey + '</code>\n\n' + formatted, { parse_mode: 'HTML' }); }
    catch (e) { console.error('[AGENCE]', e.message); }
  }
});

// === Relai agence-ZAC ===
bot.on('message', async (m) => {
  if (!config.AGENCE_ZAC_ID || m.chat.id.toString() !== config.AGENCE_ZAC_ID.toString() || !m.text) return;
  const text = m.text; let pseudo = null, st = null;
  if (text.includes('Contrat de') && text.includes('recu')) { const x = text.match(/Contrat de (.+?) recu/); if (x) { pseudo = x[1]; st = 'recu'; } }
  else if (text.includes('verifie')) { const x = text.match(/Contrat de (.+?) verifie/); if (x) { pseudo = x[1]; st = 'verifie'; } }
  else if (text.includes('VALIDE')) { const x = text.match(/VALIDE\s*:?\s*(.+)/); if (x) { pseudo = x[1].trim(); st = 'valide'; } }
  if (!pseudo || !st) return;
  const contrat = db.contrats.find(c => c.data && c.data.telegram && c.data.telegram.includes(pseudo));
  if (!contrat) return;
  const demo = db.demarcheurs.get(contrat.demarcheurKey);
  if (!demo || !demo.groupId) return;

  if (st === 'recu') {
    bot.sendMessage(demo.groupId, '\u2705 Contrat de <b>' + pseudo + '</b> recu.\n\n<i>Il part en validation. Je te previens a chaque etape.</i>', { parse_mode: 'HTML' });
    contrat.status = 'en validation';
  } else if (st === 'verifie') {
    bot.sendMessage(demo.groupId, '\ud83d\udce4 Contrat de <b>' + pseudo + '</b> verifie.\n\n<i>Envoye a Celsius pour la creation du compte.</i>', { parse_mode: 'HTML' });
    contrat.status = 'verifie';
  } else if (st === 'valide') {
    bot.sendMessage(demo.groupId,
      '\ud83c\udf89 <b>CONTRAT VALIDE : ' + pseudo + '</b>\n\n' +
      '\u2705 Celsius a cree son compte et le contrat est enregistre.\n\n' +
      '\ud83d\udc49 <b>Previens ton profil maintenant :</b>',
      { parse_mode: 'HTML' });
    bot.sendMessage(demo.groupId, 'Bonne nouvelle, ton contrat Celsius est valide \u2705 Un responsable va te contacter ici sur Telegram : il t\'enverra ton lien d\'affiliation et toutes les informations pour la suite. C\'est lui qui te suivra a partir de maintenant \ud83d\udc4d');
    contrat.status = 'valide';
  }
  saveDB();
});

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

console.log('Inner Circle Bot OK | ' + db.demarcheurs.size + ' demarcheurs | ' + db.pending.size + ' pending');
