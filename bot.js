const TelegramBot = require('node-telegram-bot-api');
const config = require('./config');
const msg = require('./messages');
const fs = require('fs');

const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });

const db = {
  demarcheurs: new Map(),
  contrats: []
};

const DB_FILE = __dirname + '/db.json';

function saveDB() {
  const data = {
    demarcheurs: Object.fromEntries(db.demarcheurs),
    contrats: db.contrats
  };
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (data.demarcheurs) {
        for (const [k, v] of Object.entries(data.demarcheurs)) {
          db.demarcheurs.set(k, v);
        }
      }
      if (data.contrats) db.contrats = data.contrats;
      console.log('[DB] Chargee :', db.demarcheurs.size, 'demarcheurs,', db.contrats.length, 'contrats');
    }
  } catch (e) {
    console.log('[DB] Nouvelle base');
  }
}

loadDB();

// ========================================
// AUTO-SETUP: Creer le groupe forum si besoin
// ========================================
async function ensureForumGroup() {
  if (!config.FORUM_GROUP_ID) {
    console.log('[SETUP] Pas de FORUM_GROUP_ID configure.');
    console.log('[SETUP] Cree un supergroupe avec les topics actives, ajoute le bot en admin,');
    console.log('[SETUP] puis ajoute FORUM_GROUP_ID dans les variables Railway.');
    return false;
  }
  try {
    const chat = await bot.getChat(config.FORUM_GROUP_ID);
    if (!chat.is_forum) {
      console.log('[SETUP] Le groupe ' + config.FORUM_GROUP_ID + ' n a pas les topics actives.');
      console.log('[SETUP] Active les topics dans les parametres du groupe.');
      return false;
    }
    console.log('[SETUP] Groupe forum OK : ' + chat.title);
    return true;
  } catch (e) {
    console.log('[SETUP] Erreur acces groupe forum:', e.message);
    return false;
  }
}

// ========================================
// /start — Enregistrement en prive
// ========================================
bot.onText(/\/start/, async (message) => {
  if (message.chat.type !== 'private') return;
  bot.sendMessage(message.chat.id,
    'Bienvenue sur Inner Circle Bot\n\nEnvoie ta cle d acces pour activer ton espace demarcheur.\nFormat : IC-DEM-XXXXXXXX');
});

// ========================================
// ENREGISTREMENT AUTOMATIQUE
// ========================================
bot.onText(/^IC-DEM-[A-Z0-9]{8}$/i, async (message) => {
  if (message.chat.type !== 'private') return;
  const userId = message.from.id;
  const username = message.from.username || '';
  const firstName = message.from.first_name || username || 'Demarcheur';
  const key = message.text.trim().toUpperCase();

  // Deja enregistre ?
  if (db.demarcheurs.has(key)) {
    const existing = db.demarcheurs.get(key);
    if (existing.tgId === userId) {
      bot.sendMessage(message.chat.id, 'Tu es deja enregistre. Ton espace est actif.');
    } else {
      bot.sendMessage(message.chat.id, 'Cette cle est deja utilisee par un autre demarcheur.');
    }
    return;
  }

  bot.sendMessage(message.chat.id, 'Creation de ton espace en cours...');

  try {
    // Creer le topic dans le groupe forum
    let topicId = null;
    if (config.FORUM_GROUP_ID) {
      try {
        const topic = await bot.createForumTopic(config.FORUM_GROUP_ID, firstName + ' - ' + key.slice(-4), {
          icon_color: 7322096
        });
        topicId = topic.message_thread_id;
        console.log('[TOPIC] Cree pour ' + firstName + ' : thread ' + topicId);
      } catch (e) {
        console.error('[TOPIC] Erreur creation topic:', e.message);
      }
    }

    const demarcheur = {
      name: firstName,
      tgUsername: username,
      tgId: userId,
      topicId: topicId,
      key: key,
      contrats: [],
      createdAt: new Date().toISOString()
    };

    db.demarcheurs.set(key, demarcheur);
    saveDB();

    // Confirmer en prive
    bot.sendMessage(message.chat.id,
      'Cle validee !\n\n' +
      'Ton profil demarcheur est cree.\n' +
      'Username : @' + (username || 'non renseigne') + '\n' +
      'Cle : ' + key + '\n\n' +
      'Ton espace demarcheur est pret dans le groupe Inner Circle.');

    // Envoyer le welcome dans le topic du groupe forum
    if (topicId && config.FORUM_GROUP_ID) {
      try {
        await bot.sendMessage(config.FORUM_GROUP_ID, msg.welcomeMessage(firstName), {
          parse_mode: 'Markdown',
          reply_markup: msg.welcomeKeyboard(),
          message_thread_id: topicId
        });
      } catch (e) {
        console.error('[WELCOME] Erreur envoi dans topic:', e.message);
      }
    }

    // Notifier admin
    bot.sendMessage(config.ADMIN_ID,
      'Nouveau demarcheur enregistre\n\n' +
      'Nom : ' + firstName + '\n' +
      'Username : @' + (username || 'aucun') + '\n' +
      'Cle : ' + key + '\n' +
      'ID : ' + userId + '\n' +
      'Topic : ' + (topicId || 'non cree'));

  } catch (err) {
    console.error('[ERREUR] Enregistrement:', err);
    bot.sendMessage(message.chat.id, 'Erreur lors de l enregistrement. Reessaie.');
  }
});

// ========================================
// BOUTONS INLINE (callbacks)
// ========================================
bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
  const threadId = query.message.message_thread_id;
  const data = query.data;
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

  const opts = {};
  if (threadId) opts.message_thread_id = threadId;

  try {
    await bot.sendMessage(chatId, text, opts);
  } catch (e) {
    await bot.sendMessage(chatId, text.replace(/\\\\/g, ''), opts);
  }
  bot.answerCallbackQuery(query.id);
});

// ========================================
// DETECTION DE CONTRAT (message dans un topic)
// ========================================
bot.on('message', async (message) => {
  if (message.chat.type === 'private') return;
  if (!message.text) return;
  if (message.chat.id.toString() === config.AGENCE_ZAC_ID?.toString()) return;

  const chatId = message.chat.id;
  const threadId = message.message_thread_id;
  const text = message.text;

  if (text.includes('Influenceur') && text.includes('Telegram personnel') && text.includes('CPA')) {
    // Trouver le demarcheur par son topicId
    let demoKey = null;
    let demo = null;
    for (const [k, d] of db.demarcheurs) {
      if (d.topicId && d.topicId === threadId) {
        demoKey = k;
        demo = d;
        break;
      }
    }
    if (!demo) return;

    const isSpecial = text.toUpperCase().includes('DEMANDE SPECIALE');
    const lines = text.split('\n').map(l => l.trim());

    const getValue = (prefix) => {
      const line = lines.find(l => l.toLowerCase().startsWith(prefix.toLowerCase()));
      if (!line) return '';
      return line.split(':').slice(1).join(':').trim();
    };

    const contratData = {
      telegram: getValue('Telegram personnel'),
      emailCelsius: getValue('Email Celsius') || getValue('Pseudo Celsius'),
      reseaux: getValue('Reseaux sociaux'),
      pays: getValue('Pays et langue'),
      cpa: getValue('CPA'),
      revshare: getValue('RevShare'),
      isSpecial: isSpecial
    };

    const contrat = {
      id: Date.now(),
      demarcheurKey: demoKey,
      demarcheurName: demo.name,
      data: contratData,
      status: 'envoye',
      topicId: threadId,
      messageId: message.message_id,
      createdAt: new Date().toISOString()
    };
    db.contrats.push(contrat);
    saveDB();

    const opts = { reply_to_message_id: message.message_id };
    if (threadId) opts.message_thread_id = threadId;

    bot.sendMessage(chatId,
      'Contrat detecte et envoye en validation.\nInfluenceur : ' + (contratData.telegram || 'inconnu') +
      '\nType : ' + (isSpecial ? 'Demande speciale (CPA 5EUR)' : 'Standard (CPA 10EUR)'),
      opts);

    // Envoyer dans agence-ZAC
    if (config.AGENCE_ZAC_ID) {
      const formatted = msg.formatContractForAgence(contratData, demo.tgUsername, '');
      try {
        await bot.sendMessage(config.AGENCE_ZAC_ID,
          'Nouveau contrat de ' + demo.name + ' (@' + (demo.tgUsername || '') + ')\nCle : ' + demoKey + '\n\n' + formatted);
        console.log('[CONTRAT] Envoye dans agence-ZAC:', contratData.telegram);
      } catch (e) {
        console.error('[ERREUR] Envoi agence-ZAC:', e.message);
        bot.sendMessage(config.ADMIN_ID, 'Erreur envoi contrat dans agence-ZAC:\n' + e.message);
      }
    }
  }
});

// ========================================
// ECOUTE AGENCE-ZAC (relai des validations)
// ========================================
bot.on('message', async (message) => {
  if (!config.AGENCE_ZAC_ID) return;
  if (message.chat.id.toString() !== config.AGENCE_ZAC_ID.toString()) return;
  if (!message.text) return;

  const text = message.text;
  let pseudo = null;
  let statusType = null;

  if (text.includes('Contrat de') && text.includes('recu') && text.includes('validation')) {
    const m = text.match(/Contrat de (.+?) recu/);
    if (m) { pseudo = m[1]; statusType = 'recu'; }
  } else if (text.includes('Contrat de') && text.includes('verifie')) {
    const m = text.match(/Contrat de (.+?) verifie/);
    if (m) { pseudo = m[1]; statusType = 'verifie'; }
  } else if (text.includes('CONTRAT VALIDE') || (text.includes('contrat') && text.includes('valide') && text.includes('cree'))) {
    const m = text.match(/VALIDE\\s*:?\\s*(.+?)[\\n\\r]/);
    if (m) { pseudo = m[1].trim(); statusType = 'valide'; }
  }

  if (!pseudo || !statusType) return;

  const contrat = db.contrats.find(c =>
    c.data && c.data.telegram && (
      c.data.telegram.includes(pseudo) ||
      (c.data.emailCelsius && c.data.emailCelsius.includes(pseudo))
    )
  );

  if (!contrat) {
    console.log('[RELAI] Pseudo non trouve:', pseudo);
    return;
  }

  const topicId = contrat.topicId;
  const groupId = config.FORUM_GROUP_ID;

  if (!groupId || !topicId) return;

  const opts = { message_thread_id: topicId };

  try {
    if (statusType === 'recu') {
      await bot.sendMessage(groupId, 'Contrat de ' + pseudo + ' recu : il part en validation.', opts);
      contrat.status = 'en validation';
    } else if (statusType === 'verifie') {
      await bot.sendMessage(groupId, 'Contrat de ' + pseudo + ' verifie : envoye a Celsius pour la creation du compte.', opts);
      contrat.status = 'verifie';
    } else if (statusType === 'valide') {
      await bot.sendMessage(groupId,
        'CONTRAT VALIDE : ' + pseudo + '\nCelsius a cree son compte et le contrat est enregistre.\n\nPreviens ton profil maintenant.', opts);
      await bot.sendMessage(groupId,
        'Bonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter ici sur Telegram.', opts);
      contrat.status = 'valide';
    }
    saveDB();
    console.log('[RELAI] ' + statusType + ' pour', pseudo, '-> topic', topicId);
  } catch (e) {
    console.error('[ERREUR] Relai vers topic:', e.message);
  }
});

// ========================================
// COMMANDES ADMIN
// ========================================
bot.onText(/\/stats/, async (message) => {
  if (message.from.id !== config.ADMIN_ID) return;
  const totalDemo = db.demarcheurs.size;
  const totalContrats = db.contrats.length;
  const valides = db.contrats.filter(c => c.status === 'valide').length;
  const enCours = db.contrats.filter(c => c.status !== 'valide' && c.status !== 'refuse').length;

  bot.sendMessage(message.chat.id,
    'Stats Inner Circle\n\nDemarcheurs : ' + totalDemo +
    '\nContrats envoyes : ' + totalContrats +
    '\nValides : ' + valides +
    '\nEn cours : ' + enCours);
});

bot.onText(/\/list/, async (message) => {
  if (message.from.id !== config.ADMIN_ID) return;
  let text = 'Demarcheurs enregistres\n\n';
  for (const [key, demo] of db.demarcheurs) {
    text += '- ' + demo.name + ' (@' + (demo.tgUsername || '?') + ') - ' + key;
    text += demo.topicId ? ' [topic OK]' : ' [pas de topic]';
    text += ' - ' + (demo.contrats?.length || 0) + ' contrats\n';
  }
  if (db.demarcheurs.size === 0) text += 'Aucun demarcheur enregistre.';
  bot.sendMessage(message.chat.id, text);
});

// ========================================
// DEMARRAGE
// ========================================
ensureForumGroup().then(ok => {
  if (ok) console.log('[BOT] Groupe forum connecte');
  else console.log('[BOT] Groupe forum non configure - le bot fonctionnera en mode prive uniquement');
});

console.log('Inner Circle Bot demarre');
console.log('Demarcheurs:', db.demarcheurs.size);
console.log('Contrats:', db.contrats.length);
console.log('En attente de messages...');
