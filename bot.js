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

// /start
bot.onText(/\/start/, async (m) => {
  if (m.chat.type !== 'private') return;
  let isReg = false;
  for (const [k, d] of db.demarcheurs) { if (d.tgId === m.from.id) { isReg = true; break; } }

  if (isReg) {
    bot.sendMessage(m.chat.id,
      '*INNER CIRCLE*\n\n' +
      'Content de te revoir, *' + m.from.first_name + '* !\n\n' +
      'Ton espace demarcheur est actif.\n' +
      'Tes commandes et contrats sont dans ton groupe dedie.',
      { parse_mode: 'Markdown' });
  } else {
    bot.sendMessage(m.chat.id,
      '*INNER CIRCLE*\n\n' +
      'Bienvenue ' + m.from.first_name + '.\n\n' +
      'Tu es ici pour devenir apporteur d affaires et toucher des commissions sur chaque deal.\n\n' +
      'Pour activer ton espace :\n\n' +
      '/key TA-CLE\n\n' +
      'Exemple : /key IC-DEM-2B8C4E1F\n\n' +
      'Pas de cle ? Contacte @' + config.ADMIN_USERNAME,
      { parse_mode: 'Markdown' });
  }
});

// /key
bot.onText(/\/key\s+(IC-DEM-[A-Z0-9]{8})/i, async (m, match) => {
  if (m.chat.type !== 'private') return;
  const userId = m.from.id;
  const username = m.from.username || '';
  const firstName = m.from.first_name || username || 'Demarcheur';
  const key = match[1].trim().toUpperCase();

  if (db.demarcheurs.has(key)) {
    const ex = db.demarcheurs.get(key);
    bot.sendMessage(m.chat.id, ex.tgId === userId ? 'Tu es deja enregistre.' : 'Cle deja utilisee.');
    return;
  }
  if (db.pending.has(key)) { bot.sendMessage(m.chat.id, 'Ta demande est en cours de validation.'); return; }

  db.pending.set(key, { name: firstName, tgUsername: username, tgId: userId, key: key, requestedAt: new Date().toISOString() });
  saveDB();

  bot.sendMessage(m.chat.id,
    '*INNER CIRCLE*\n\n' +
    'Cle recue !\n\n' +
    'Ta demande d acces a ete envoyee.\n' +
    'Un responsable va la valider sous peu.\n\n' +
    'Tu recevras un message ici des que ton espace sera pret.',
    { parse_mode: 'Markdown' });

  bot.sendMessage(config.ADMIN_ID,
    '*NOUVELLE DEMANDE*\n\n' +
    'Nom : *' + firstName + '*\n' +
    'Username : @' + (username || 'aucun') + '\n' +
    'ID : ' + userId + '\n' +
    'Cle : ' + key + '\n' +
    'Date : ' + new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) + '\n\n' +
    '_Cree le groupe avec le demarcheur + le bot, puis clique Valider._',
    { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: 'Valider', callback_data: 'approve_' + key }, { text: 'Refuser', callback_data: 'reject_' + key }]] } });
});

bot.onText(/^\/key$/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id, 'Envoie ta cle apres /key\n\nExemple : /key IC-DEM-2B8C4E1F');
});

// Callbacks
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

    bot.editMessageText('*VALIDE* : ' + pending.name + ' (' + key + ')', { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'Markdown' });

    bot.sendMessage(pending.tgId,
      '*INNER CIRCLE*\n\n' +
      'Acces valide !\n\n' +
      'Ton espace demarcheur est actif.\n' +
      'Tu as ete ajoute a un groupe dedie ou tu trouveras toutes tes commandes et ou tu pourras envoyer tes contrats.\n\n' +
      'Rends-toi dans le groupe pour commencer.',
      { parse_mode: 'Markdown' });
    bot.answerCallbackQuery(query.id, { text: 'Valide !' });
    return;
  }

  if (data.startsWith('reject_')) {
    const key = data.replace('reject_', '');
    const pending = db.pending.get(key);
    if (!pending) { bot.answerCallbackQuery(query.id, { text: 'Introuvable.' }); return; }
    db.pending.delete(key);
    saveDB();
    bot.editMessageText('*REFUSE* : ' + pending.name + ' (' + key + ')', { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'Markdown' });
    bot.sendMessage(pending.tgId, '*INNER CIRCLE*\n\nTa demande n a pas ete approuvee.\nContacte @' + config.ADMIN_USERNAME + ' pour plus d infos.', { parse_mode: 'Markdown' });
    bot.answerCallbackQuery(query.id, { text: 'Refuse.' });
    return;
  }

  // Boutons du groupe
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
  try { await bot.sendMessage(query.message.chat.id, text); } catch (e) { await bot.sendMessage(query.message.chat.id, text.replace(/\\/g, '')); }
  bot.answerCallbackQuery(query.id);
});

// /link dans le groupe
bot.onText(/\/link\s+(IC-DEM-[A-Z0-9]{8})/i, async (m, match) => {
  if (m.chat.type === 'private' || m.from.id !== config.ADMIN_ID) return;
  const key = match[1].toUpperCase();
  const demo = db.demarcheurs.get(key);
  if (!demo) { bot.sendMessage(m.chat.id, 'Cle ' + key + ' non trouvee.'); return; }
  demo.groupId = m.chat.id;
  saveDB();
  bot.sendMessage(m.chat.id, msg.welcomeMessage(demo.name), { parse_mode: 'Markdown', reply_markup: msg.welcomeKeyboard() });
  bot.sendMessage(m.chat.id, 'Groupe lie a ' + demo.name + ' (' + key + ')');
});

// Detection contrat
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
  const gv = (p) => { const l = lines.find(x => x.toLowerCase().startsWith(p.toLowerCase())); return l ? l.split(':').slice(1).join(':').trim() : ''; };
  const cd = { telegram: gv('Telegram personnel'), emailCelsius: gv('Email Celsius') || gv('Pseudo Celsius'), reseaux: gv('Reseaux sociaux'), pays: gv('Pays et langue'), cpa: gv('CPA'), revshare: gv('RevShare'), isSpecial: isSpecial };

  if (!cd.telegram) { bot.sendMessage(m.chat.id, 'Il manque le Telegram de l influenceur.', { reply_to_message_id: m.message_id }); return; }

  db.contrats.push({ id: Date.now(), demarcheurKey: demoKey, demarcheurName: demo.name, data: cd, status: 'envoye', groupId: m.chat.id, createdAt: new Date().toISOString() });
  saveDB();
  bot.sendMessage(m.chat.id, 'Contrat detecte et envoye en validation.\nInfluenceur : ' + cd.telegram + '\nType : ' + (isSpecial ? 'Demande speciale (CPA 5 EUR)' : 'Standard (CPA 10 EUR)'), { reply_to_message_id: m.message_id });

  if (config.AGENCE_ZAC_ID) {
    const formatted = msg.formatContractForAgence(cd, demo.tgUsername, '');
    try { await bot.sendMessage(config.AGENCE_ZAC_ID, 'Contrat de ' + demo.name + ' @' + (demo.tgUsername || '') + '\nCle : ' + demoKey + '\n\n' + formatted); }
    catch (e) { console.error('[AGENCE]', e.message); }
  }
});

// Relai agence-ZAC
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

  if (st === 'recu') { bot.sendMessage(demo.groupId, 'Contrat de ' + pseudo + ' recu : il part en validation.'); contrat.status = 'en validation'; }
  else if (st === 'verifie') { bot.sendMessage(demo.groupId, 'Contrat de ' + pseudo + ' verifie : envoye a Celsius.'); contrat.status = 'verifie'; }
  else if (st === 'valide') {
    bot.sendMessage(demo.groupId, '*CONTRAT VALIDE : ' + pseudo + '*\nCelsius a cree son compte.\n\nPreviens ton profil :', { parse_mode: 'Markdown' });
    bot.sendMessage(demo.groupId, 'Bonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter ici sur Telegram.');
    contrat.status = 'valide';
  }
  saveDB();
});

// Admin
bot.onText(/\/reset/, async (m) => { if (m.from.id !== config.ADMIN_ID) return; db.demarcheurs.clear(); db.pending.clear(); db.contrats = []; saveDB(); bot.sendMessage(m.chat.id, 'Base videe.'); });
bot.onText(/\/removekey (.+)/, async (m, match) => { if (m.from.id !== config.ADMIN_ID) return; const k = match[1].trim().toUpperCase(); db.demarcheurs.delete(k); db.pending.delete(k); saveDB(); bot.sendMessage(m.chat.id, k + ' supprime.'); });
bot.onText(/^\/stats$/, async (m) => { if (m.from.id !== config.ADMIN_ID) return; bot.sendMessage(m.chat.id, 'Stats IC\n\nDemarcheurs : ' + db.demarcheurs.size + '\nEn attente : ' + db.pending.size + '\nContrats : ' + db.contrats.length + '\nValides : ' + db.contrats.filter(c => c.status === 'valide').length); });
bot.onText(/^\/list$/, async (m) => { if (m.from.id !== config.ADMIN_ID) return; let t = 'Demarcheurs :\n'; for (const [k, d] of db.demarcheurs) t += '- ' + d.name + ' @' + (d.tgUsername || '?') + ' ' + k + (d.groupId ? ' [OK]' : ' [!]') + '\n'; if (!db.demarcheurs.size) t += 'Aucun.'; if (db.pending.size) { t += '\nEn attente :\n'; for (const [k, p] of db.pending) t += '- ' + p.name + ' @' + (p.tgUsername || '?') + ' ' + k + '\n'; } bot.sendMessage(m.chat.id, t); });
bot.onText(/\/broadcast (.+)/, async (m, match) => { if (m.from.id !== config.ADMIN_ID) return; let s = 0; for (const [k, d] of db.demarcheurs) { try { await bot.sendMessage(d.tgId, 'Inner Circle :\n\n' + match[1]); s++; } catch (e) {} } bot.sendMessage(m.chat.id, 'Envoye a ' + s + '.'); });

console.log('Inner Circle Bot OK | ' + db.demarcheurs.size + ' demarcheurs | ' + db.pending.size + ' pending');
