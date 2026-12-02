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
// AUTO-SETUP: Verifier le groupe forum
// ========================================
async function ensureForumGroup() {
  if (!config.FORUM_GROUP_ID) {
    console.log('[SETUP] Pas de FORUM_GROUP_ID configure.');
    return false;
  }
  try {
    const chat = await bot.getChat(config.FORUM_GROUP_ID);
    if (!chat.is_forum) {
      console.log('[SETUP] Le groupe n a pas les topics actives.');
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
// /start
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

    bot.sendMessage(message.chat.id,
      'Cle validee !\n\nTon profil demarcheur est cree.\nUsername : @' + (username || 'non renseigne') +
      '\nCle : ' + key + '\n\nTon espace demarcheur est pret.');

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

    bot.sendMessage(config.ADMIN_ID,
      'Nouveau demarcheur\n\nNom : ' + firstName +
      '\nUsername : @' + (username || 'aucun') +
      '\nCle : ' + key +
      '\nID : ' + userId +
      '\nTopic : ' + (topicId || 'non cree'));

  } catch (err) {
    console.error('[ERREUR] Enregistrement:', err);
    bot.sendMessage(message.chat.id, 'Erreur lors de l enregistrement. Reessaie.');
  }
});

// ========================================
// BOUTONS INLINE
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
// DETECTION CONTRAT
// ========================================
bot.on('message', async (message) => {
  if (message.chat.type === 'private') return;
  if (!message.text) return;
  if (config.AGENCE_ZAC_ID && message.chat.id.toString() === config.AGENCE_ZAC_ID.toString()) return;

  const chatId = message.chat.id;
  const threadId = message.message_thread_id;
  const text = message.text;

  if (text.includes('Influenceur') && text.includes('Telegram personnel') && text.includes('CPA')) {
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

    if (config.AGENCE_ZAC_ID) {
      const formatted = msg.formatContractForAgence(contratData, demo.tgUsername, '');
      try {
        await bot.sendMessage(config.AGENCE_ZAC_ID,
          'Nouveau contrat de ' + demo.name + ' (@' + (demo.tgUsername || '') + ')\nCle : ' + demoKey + '\n\n' + formatted);
      } catch (e) {
        console.error('[ERREUR] Envoi agence-ZAC:', e.message);
      }
    }
  }
});

// ========================================
// RELAI AGENCE-ZAC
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

  if (!contrat) return;

  const topicId = contrat.topicId;
  const groupId = config.FORUM_GROUP_ID;
  if (!groupId || !topicId) return;

  const opts = { message_thread_id: topicId };

  try {
    if (statusType === 'recu') {
      await bot.sendMessage(groupId, 'Contrat de ' + pseudo + ' recu : il part en validation.', opts);
      contrat.status = 'en validation';
    } else if (statusType === 'verifie') {
      await bot.sendMessage(groupId, 'Contrat de ' + pseudo + ' verifie : envoye a Celsius.', opts);
      contrat.status = 'verifie';
    } else if (statusType === 'valide') {
      await bot.sendMessage(groupId, 'CONTRAT VALIDE : ' + pseudo + '\nCompte cree. Previens ton profil.', opts);
      await bot.sendMessage(groupId, 'Bonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter.', opts);
      contrat.status = 'valide';
    }
    saveDB();
  } catch (e) {
    console.error('[ERREUR] Relai vers topic:', e.message);
  }
});

// ========================================
// COMMANDES ADMIN
// ========================================
bot.onText(/\/reset/, async (message) => {
  if (message.from.id !== config.ADMIN_ID) return;
  db.demarcheurs.clear();
  db.contrats = [];
  saveDB();
  bot.sendMessage(message.chat.id, 'Base de donnees videe. Tous les demarcheurs et contrats ont ete supprimes.');
});

bot.onText(/\/removekey (.+)/, async (message, match) => {
  if (message.from.id !== config.ADMIN_ID) return;
  const key = match[1].trim().toUpperCase();
  if (db.demarcheurs.has(key)) {
    db.demarcheurs.delete(key);
    saveDB();
    bot.sendMessage(message.chat.id, 'Cle ' + key + ' supprimee.');
  } else {
    bot.sendMessage(message.chat.id, 'Cle ' + key + ' non trouvee.');
  }
});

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
    text += '\n';
  }
  if (db.demarcheurs.size === 0) text += 'Aucun demarcheur enregistre.';
  bot.sendMessage(message.chat.id, text);
});

// ========================================
// DEMARRAGE
// ========================================
ensureForumGroup().then(ok => {
  if (ok) console.log('[BOT] Groupe forum connecte');
  else console.log('[BOT] Groupe forum non configure');
});

console.log('Inner Circle Bot demarre');
console.log('Demarcheurs:', db.demarcheurs.size);
console.log('Contrats:', db.contrats.length);
console.log('En attente de messages...');
