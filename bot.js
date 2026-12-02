const TelegramBot = require('node-telegram-bot-api');
const config = require('./config');
const msg = require('./messages');
const fs = require('fs');

const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });

// ========================================
// BASE DE DONNEES
// ========================================
const db = { demarcheurs: new Map(), contrats: [] };
const DB_FILE = __dirname + '/db.json';

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify({
    demarcheurs: Object.fromEntries(db.demarcheurs),
    contrats: db.contrats
  }, null, 2));
}

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (data.demarcheurs) for (const [k, v] of Object.entries(data.demarcheurs)) db.demarcheurs.set(k, v);
      if (data.contrats) db.contrats = data.contrats;
      console.log('[DB] ' + db.demarcheurs.size + ' demarcheurs, ' + db.contrats.length + ' contrats');
    }
  } catch (e) { console.log('[DB] Nouvelle base'); }
}
loadDB();

// ========================================
// Configurer les commandes du menu BotFather
// ========================================
bot.setMyCommands([
  { command: 'start', description: 'Demarrer / Activer ton espace' }
]);

// ========================================
// /start — Bouton Start
// ========================================
bot.onText(/\/start/, async (m) => {
  if (m.chat.type !== 'private') return;

  // Verifier si deja enregistre
  let demo = null;
  for (const [k, d] of db.demarcheurs) {
    if (d.tgId === m.from.id) { demo = d; break; }
  }

  if (demo) {
    // Deja inscrit -> message court
    bot.sendMessage(m.chat.id,
      'Salut ' + m.from.first_name + ' ! Ton espace est actif.\n\n' +
      'Tes contrats et commandes sont dans le groupe Inner Circle, dans ton topic dedie.\n\n' +
      'Envoie /aide ici si tu as une question.');
  } else {
    // Pas inscrit -> demander la cle
    bot.sendMessage(m.chat.id,
      'INNER CIRCLE\n\n' +
      'Bienvenue ' + m.from.first_name + '.\n\n' +
      'Pour activer ton espace demarcheur et rejoindre le groupe, envoie ta cle d acces :\n\n' +
      'IC-DEM-XXXXXXXX\n\n' +
      'Tu n as pas de cle ? Contacte @' + config.ADMIN_USERNAME);
  }
});

// ========================================
// ENREGISTREMENT — Cle en DM
// ========================================
bot.onText(/^IC-DEM-[A-Z0-9]{8}$/i, async (m) => {
  if (m.chat.type !== 'private') return;
  const userId = m.from.id;
  const username = m.from.username || '';
  const firstName = m.from.first_name || username || 'Demarcheur';
  const key = m.text.trim().toUpperCase();

  if (db.demarcheurs.has(key)) {
    const existing = db.demarcheurs.get(key);
    if (existing.tgId === userId) {
      bot.sendMessage(m.chat.id, 'Tu es deja enregistre avec cette cle.');
    } else {
      bot.sendMessage(m.chat.id, 'Cette cle est deja utilisee.');
    }
    return;
  }

  bot.sendMessage(m.chat.id, 'Verification...');

  try {
    let topicId = null;
    if (config.FORUM_GROUP_ID) {
      try {
        const topic = await bot.createForumTopic(config.FORUM_GROUP_ID, firstName + ' - ' + key.slice(-4), { icon_color: 7322096 });
        topicId = topic.message_thread_id;
      } catch (e) { console.error('[TOPIC]', e.message); }
    }

    const demarcheur = {
      name: firstName,
      tgUsername: username,
      tgId: userId,
      topicId: topicId,
      key: key,
      createdAt: new Date().toISOString()
    };

    db.demarcheurs.set(key, demarcheur);
    saveDB();

    // Message de confirmation en DM (simple)
    bot.sendMessage(m.chat.id,
      'Cle validee ! Bienvenue ' + firstName + '.\n\n' +
      'Ton espace est cree.' +
      (config.FORUM_GROUP_ID ? '\n\nRejoins le groupe Inner Circle pour acceder a ton espace, tes commandes et envoyer tes contrats.' : ''));

    // Message de bienvenue dans le topic du forum
    if (topicId && config.FORUM_GROUP_ID) {
      try {
        await bot.sendMessage(config.FORUM_GROUP_ID,
          'Bienvenue ' + firstName + ' !\n\n' +
          'Ceci est ton espace demarcheur. Tout se passe ici.\n\n' +
          'COMMANDES :\n' +
          '/contrat - Envoyer un contrat\n' +
          '/special - Demande speciale\n' +
          '/modele - Copier le modele\n' +
          '/remuneration - Ta remuneration\n' +
          '/inscription - Inscrire un influenceur\n' +
          '/process - Etapes apres l envoi\n' +
          '/aide - Aide et astuces\n' +
          '/stats - Tes stats\n\n' +
          'Commence par /aide puis envoie ton premier contrat avec /contrat',
          { message_thread_id: topicId });
      } catch (e) { console.error('[WELCOME]', e.message); }
    }

    // Notifier admin
    bot.sendMessage(config.ADMIN_ID,
      'Nouveau demarcheur !\n' + firstName + ' @' + (username || '?') + '\n' + key);

  } catch (err) {
    console.error('[ERREUR]', err);
    bot.sendMessage(m.chat.id, 'Erreur. Contacte @' + config.ADMIN_USERNAME);
  }
});

// ========================================
// /aide en DM (la seule commande en prive)
// ========================================
bot.onText(/\/aide/, async (m) => {
  if (m.chat.type === 'private') {
    bot.sendMessage(m.chat.id,
      'AIDE\n\n' +
      'Toutes tes commandes sont dans le groupe Inner Circle, dans ton topic dedie.\n\n' +
      'Si tu n as pas acces au groupe, contacte @' + config.ADMIN_USERNAME + '\n\n' +
      'Commandes du groupe :\n' +
      '/contrat - Envoyer un contrat\n' +
      '/remuneration - Ta remuneration\n' +
      '/stats - Tes stats');
    return;
  }
  // Dans le groupe
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id, msg.aideMessage(), opts);
});

// ========================================
// COMMANDES DANS LE GROUPE (topics)
// ========================================
bot.onText(/\/contrat/, async (m) => {
  if (m.chat.type === 'private') return;
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id,
    'ENVOYER UN CONTRAT\n\n' +
    'Copie, remplis et envoie ici :\n\n' +
    'Influenceur\n' +
    'Telegram personnel : @\n' +
    'Email Celsius Partner :\n' +
    'Pseudo Celsius Partner :\n' +
    'Reseaux sociaux (liens) :\n' +
    'Pays et langue de l audience :\n\n' +
    'Conditions\n' +
    'CPA :\n' +
    'RevShare :\n\n' +
    'Verifie avant :\n' +
    '- Profil pas deja inscrit sur Celsius\n' +
    '- Max 70 CPA + 40% RevShare\n' +
    '- Au-dessus ? Utilise /special', opts);
});

bot.onText(/\/special/, async (m) => {
  if (m.chat.type === 'private') return;
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id,
    'DEMANDE SPECIALE\n\n' +
    'Au-dessus de 70 CPA + 40% RevShare.\nTa part : 5 EUR CPA par FTD.\n\n' +
    'DEMANDE SPECIALE\n\n' +
    'Influenceur\nTelegram : @\nEmail Celsius Partner :\nReseaux (liens) :\nPays :\nAbonnes :\nEngagement :\n\nConditions\nCPA :\nRevShare :\n\nJustification :', opts);
});

bot.onText(/\/modele/, async (m) => {
  if (m.chat.type === 'private') return;
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id,
    'Influenceur\nTelegram personnel : @\nEmail Celsius Partner :\nPseudo Celsius Partner :\nReseaux sociaux (liens) :\nPays et langue :\n\nConditions\nCPA :\nRevShare :', opts);
});

bot.onText(/\/remuneration/, async (m) => {
  if (m.chat.type === 'private') return;
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id, msg.remunerationMessage(), opts);
});

bot.onText(/\/inscription/, async (m) => {
  if (m.chat.type === 'private') return;
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id, msg.inscriptionMessage(), opts);
});

bot.onText(/\/process/, async (m) => {
  if (m.chat.type === 'private') return;
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id, msg.apresEnvoiMessage(), opts);
});

bot.onText(/\/stats/, async (m) => {
  // Admin global
  if (m.from.id === config.ADMIN_ID && m.chat.type === 'private') {
    const totalDemo = db.demarcheurs.size;
    const totalContrats = db.contrats.length;
    const valides = db.contrats.filter(c => c.status === 'valide').length;
    bot.sendMessage(m.chat.id, 'Stats IC\n\nDemarcheurs : ' + totalDemo + '\nContrats : ' + totalContrats + '\nValides : ' + valides);
    return;
  }

  // Stats perso dans le groupe
  const opts = {};
  if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
  let demoKey = null;
  for (const [k, d] of db.demarcheurs) {
    if (d.tgId === m.from.id) { demoKey = k; break; }
  }
  if (!demoKey) return;
  const mes = db.contrats.filter(c => c.demarcheurKey === demoKey);
  const valides = mes.filter(c => c.status === 'valide').length;
  bot.sendMessage(m.chat.id,
    'Tes stats :\n\nContrats : ' + mes.length + '\nValides : ' + valides + '\nEn cours : ' + (mes.length - valides) + '\nGains : ' + (valides * 10) + ' EUR', opts);
});

// ========================================
// DETECTION CONTRAT (dans le topic)
// ========================================
bot.on('message', async (m) => {
  if (!m.text || m.text.startsWith('/')) return;
  if (config.AGENCE_ZAC_ID && m.chat.id.toString() === config.AGENCE_ZAC_ID.toString()) return;

  const text = m.text;
  if (!text.includes('Influenceur') || !text.includes('Telegram personnel') || !text.includes('CPA')) return;

  // Trouver le demarcheur
  let demoKey = null;
  let demo = null;

  if (m.chat.type === 'private') {
    for (const [k, d] of db.demarcheurs) {
      if (d.tgId === m.from.id) { demoKey = k; demo = d; break; }
    }
  } else if (m.message_thread_id) {
    for (const [k, d] of db.demarcheurs) {
      if (d.topicId === m.message_thread_id) { demoKey = k; demo = d; break; }
    }
  }

  if (!demo) return;

  const isSpecial = text.toUpperCase().includes('DEMANDE SPECIALE');
  const lines = text.split('\n').map(l => l.trim());
  const getValue = (p) => {
    const l = lines.find(x => x.toLowerCase().startsWith(p.toLowerCase()));
    return l ? l.split(':').slice(1).join(':').trim() : '';
  };

  const cd = {
    telegram: getValue('Telegram personnel'),
    emailCelsius: getValue('Email Celsius') || getValue('Pseudo Celsius'),
    reseaux: getValue('Reseaux sociaux'),
    pays: getValue('Pays et langue'),
    cpa: getValue('CPA'),
    revshare: getValue('RevShare'),
    isSpecial: isSpecial
  };

  if (!cd.telegram) {
    const opts = {};
    if (m.message_thread_id) opts.message_thread_id = m.message_thread_id;
    bot.sendMessage(m.chat.id, 'Il manque le Telegram de l influenceur. Corrige et renvoie.', opts);
    return;
  }

  db.contrats.push({
    id: Date.now(), demarcheurKey: demoKey, demarcheurName: demo.name,
    data: cd, status: 'envoye', topicId: demo.topicId, createdAt: new Date().toISOString()
  });
  saveDB();

  // Confirmer
  const confirmOpts = {};
  if (m.message_thread_id) confirmOpts.message_thread_id = m.message_thread_id;
  bot.sendMessage(m.chat.id,
    'Contrat envoye !\n\nInfluenceur : ' + cd.telegram +
    '\nType : ' + (isSpecial ? 'Special (5 EUR/FTD)' : 'Standard (10 EUR/FTD)') +
    '\n\nTu seras notifie a chaque etape.', confirmOpts);

  // Notifier en DM aussi si c est dans le groupe
  if (m.chat.type !== 'private') {
    bot.sendMessage(demo.tgId, 'Ton contrat pour ' + cd.telegram + ' a ete envoye en validation.');
  }

  // Agence-ZAC
  if (config.AGENCE_ZAC_ID) {
    const formatted = msg.formatContractForAgence(cd, demo.tgUsername, '');
    try {
      await bot.sendMessage(config.AGENCE_ZAC_ID,
        'Contrat de ' + demo.name + ' @' + (demo.tgUsername || '') + '\nCle : ' + demoKey + '\n\n' + formatted);
    } catch (e) { console.error('[AGENCE]', e.message); }
  }
});

// ========================================
// RELAI AGENCE-ZAC → Notifs prive + topic
// ========================================
bot.on('message', async (m) => {
  if (!config.AGENCE_ZAC_ID) return;
  if (m.chat.id.toString() !== config.AGENCE_ZAC_ID.toString()) return;
  if (!m.text) return;

  const text = m.text;
  let pseudo = null, statusType = null;

  if (text.includes('Contrat de') && text.includes('recu')) {
    const x = text.match(/Contrat de (.+?) recu/);
    if (x) { pseudo = x[1]; statusType = 'recu'; }
  } else if (text.includes('verifie')) {
    const x = text.match(/Contrat de (.+?) verifie/);
    if (x) { pseudo = x[1]; statusType = 'verifie'; }
  } else if (text.includes('VALIDE')) {
    const x = text.match(/VALIDE[\\s:]*(.+?)[\\ n\\r]/);
    if (x) { pseudo = x[1].trim(); statusType = 'valide'; }
  }

  if (!pseudo || !statusType) return;
  const contrat = db.contrats.find(c => c.data && c.data.telegram && c.data.telegram.includes(pseudo));
  if (!contrat) return;
  const demo = db.demarcheurs.get(contrat.demarcheurKey);
  if (!demo) return;

  const msgs = {
    recu: 'Contrat ' + pseudo + ' recu, en validation.',
    verifie: 'Contrat ' + pseudo + ' verifie, envoye a Celsius.',
    valide: 'CONTRAT VALIDE : ' + pseudo + ' !\nCompte cree. Previens l influenceur :'
  };

  // DM au demarcheur
  bot.sendMessage(demo.tgId, msgs[statusType]);
  if (statusType === 'valide') {
    bot.sendMessage(demo.tgId, 'Bonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter sur Telegram pour t envoyer ton lien et toutes les infos.');
  }

  // Topic du forum
  if (demo.topicId && config.FORUM_GROUP_ID) {
    try {
      await bot.sendMessage(config.FORUM_GROUP_ID, msgs[statusType], { message_thread_id: demo.topicId });
      if (statusType === 'valide') {
        await bot.sendMessage(config.FORUM_GROUP_ID, 'Message a copier pour l influenceur :\n\nBonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter sur Telegram.', { message_thread_id: demo.topicId });
      }
    } catch (e) {}
  }

  contrat.status = statusType === 'recu' ? 'en validation' : statusType;
  saveDB();
});

// ========================================
// ADMIN (toi seul, en DM)
// ========================================
bot.onText(/\/reset/, async (m) => {
  if (m.from.id !== config.ADMIN_ID) return;
  db.demarcheurs.clear(); db.contrats = []; saveDB();
  bot.sendMessage(m.chat.id, 'Base videe.');
});

bot.onText(/\/removekey (.+)/, async (m, match) => {
  if (m.from.id !== config.ADMIN_ID) return;
  const key = match[1].trim().toUpperCase();
  if (db.demarcheurs.has(key)) { db.demarcheurs.delete(key); saveDB(); bot.sendMessage(m.chat.id, key + ' supprime.'); }
  else bot.sendMessage(m.chat.id, key + ' non trouve.');
});

bot.onText(/\/list/, async (m) => {
  if (m.from.id !== config.ADMIN_ID) return;
  let t = 'Demarcheurs :\n\n';
  for (const [k, d] of db.demarcheurs) {
    t += '- ' + d.name + ' @' + (d.tgUsername || '?') + ' | ' + k + '\n';
  }
  if (!db.demarcheurs.size) t += 'Aucun.';
  bot.sendMessage(m.chat.id, t);
});

bot.onText(/\/broadcast (.+)/, async (m, match) => {
  if (m.from.id !== config.ADMIN_ID) return;
  let sent = 0;
  for (const [k, d] of db.demarcheurs) {
    try { await bot.sendMessage(d.tgId, 'Inner Circle :\n\n' + match[1]); sent++; } catch (e) {}
  }
  bot.sendMessage(m.chat.id, 'Envoye a ' + sent + ' demarcheurs.');
});

// ========================================
// DEMARRAGE
// ========================================
if (config.FORUM_GROUP_ID) {
  bot.getChat(config.FORUM_GROUP_ID).then(c => console.log('[FORUM] ' + c.title)).catch(e => console.log('[FORUM] ' + e.message));
}
console.log('Inner Circle Bot OK');
console.log(db.demarcheurs.size + ' demarcheurs, ' + db.contrats.length + ' contrats');
