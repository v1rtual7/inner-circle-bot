const TelegramBot = require('node-telegram-bot-api');
const config = require('./config');
const msg = require('./messages');
const fs = require('fs');

const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });

const db = {
  demarcheurs: new Map(),
  groupToDemo: new Map(),
  contrats: []
};

const DB_FILE = __dirname + '/db.json';

function saveDB() {
  const data = {
    demarcheurs: Object.fromEntries(db.demarcheurs),
    groupToDemo: Object.fromEntries(db.groupToDemo),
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
      if (data.groupToDemo) {
        for (const [k, v] of Object.entries(data.groupToDemo)) {
          db.groupToDemo.set(k, v);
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

bot.onText(/\/start/, async (message) => {
  const chatId = message.chat.id;
  if (message.chat.type !== 'private') return;
  bot.sendMessage(chatId, 'Bienvenue sur Inner Circle Bot\n\nEnvoie ta cle d acces pour activer ton espace demarcheur.\nFormat : IC-DEM-XXXXXXXX');
});

bot.onText(/^IC-DEM-[A-Z0-9]{8}$/i, async (message) => {
  if (message.chat.type !== 'private') return;
  const userId = message.from.id;
  const username = message.from.username || '';
  const key = message.text.trim().toUpperCase();

  if (db.demarcheurs.has(key)) {
    const existing = db.demarcheurs.get(key);
    if (existing.tgId === userId) {
      bot.sendMessage(message.chat.id, 'Tu es deja enregistre. Ton groupe est actif.');
    } else {
      bot.sendMessage(message.chat.id, 'Cette cle est deja utilisee par un autre demarcheur.');
    }
    return;
  }

  bot.sendMessage(message.chat.id, 'Creation de ton espace en cours...');

  try {
    const demarcheur = {
      name: message.from.first_name || username || 'Demarcheur',
      tgUsername: username,
      tgId: userId,
      groupId: null,
      key: key,
      contrats: [],
      createdAt: new Date().toISOString()
    };

    db.demarcheurs.set(key, demarcheur);
    saveDB();

    bot.sendMessage(message.chat.id,
      'Cle validee !\n\nTon profil demarcheur est cree.\nUsername : @' + (username || 'non renseigne') +
      '\nCle : ' + key + '\n\nUn admin va creer ton groupe dedie et t y ajouter.');

    bot.sendMessage(config.ADMIN_ID,
      'Nouveau demarcheur enregistre\n\nNom : ' + demarcheur.name +
      '\nUsername : @' + (username || 'aucun') +
      '\nCle : ' + key + '\nID : ' + userId +
      '\n\nCree un groupe, ajoute-le + le bot, puis envoie /link ' + key + ' dans le groupe.');
  } catch (err) {
    console.error('[ERREUR] Enregistrement:', err);
    bot.sendMessage(message.chat.id, 'Erreur lors de l enregistrement. Reessaie.');
  }
});

bot.onText(/\/link\s+(IC-DEM-[A-Z0-9]{8})/i, async (message, match) => {
  const chatId = message.chat.id;
  const userId = message.from.id;
  if (message.chat.type === 'private' || userId !== config.ADMIN_ID) return;

  const key = match[1].toUpperCase();
  const demo = db.demarcheurs.get(key);

  if (!demo) {
    bot.sendMessage(chatId, 'Cle ' + key + ' non trouvee.');
    return;
  }

  demo.groupId = chatId;
  db.groupToDemo.set(chatId.toString(), key);
  saveDB();

  bot.sendMessage(chatId, msg.welcomeMessage(demo.name), {
    parse_mode: 'Markdown',
    reply_markup: msg.welcomeKeyboard()
  });

  bot.sendMessage(chatId, 'Groupe lie a ' + demo.name + ' (' + key + ')');
});

bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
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

  try {
    await bot.sendMessage(chatId, text);
  } catch (e) {
    await bot.sendMessage(chatId, text.replace(/\\/g, ''));
  }
  bot.answerCallbackQuery(query.id);
});

bot.on('message', async (message) => {
  if (message.chat.type === 'private') return;
  if (!message.text) return;

  const chatId = message.chat.id;
  const text = message.text;

  if (text.includes('Influenceur') && text.includes('Telegram personnel') && text.includes('CPA')) {
    const demoKey = db.groupToDemo.get(chatId.toString());
    if (!demoKey) return;
    const demo = db.demarcheurs.get(demoKey);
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
      groupId: chatId,
      messageId: message.message_id,
      createdAt: new Date().toISOString()
    };
    db.contrats.push(contrat);
    saveDB();

    bot.sendMessage(chatId,
      'Contrat detecte et envoye en validation.\nInfluenceur : ' + (contratData.telegram || 'inconnu') +
      '\nType : ' + (isSpecial ? 'Demande speciale (CPA 5EUR)' : 'Standard (CPA 10EUR)'),
      { reply_to_message_id: message.message_id });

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
});

bot.on('message', async (message) => {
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
    const m = text.match(/VALIDE\s*:?\s*(.+?)[\n\r]/);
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
    console.log('[RELAI] Pseudo non trouve dans les contrats:', pseudo);
    return;
  }

  const groupId = contrat.groupId;

  try {
    if (statusType === 'recu') {
      await bot.sendMessage(groupId, 'Contrat de ' + pseudo + ' recu : il part en validation.');
      contrat.status = 'en validation';
    } else if (statusType === 'verifie') {
      await bot.sendMessage(groupId, 'Contrat de ' + pseudo + ' verifie : envoye a Celsius pour la creation du compte.');
      contrat.status = 'verifie';
    } else if (statusType === 'valide') {
      await bot.sendMessage(groupId,
        'CONTRAT VALIDE : ' + pseudo + '\nCelsius a cree son compte et le contrat est enregistre.\n\nPreviens ton profil maintenant.');
      await bot.sendMessage(groupId,
        'Bonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter ici sur Telegram.');
      contrat.status = 'valide';
    }
    saveDB();
    console.log('[RELAI] ' + statusType + ' pour', pseudo, '-> groupe', groupId);
  } catch (e) {
    console.error('[ERREUR] Relai vers groupe:', e.message);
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
    text += demo.groupId ? ' OK' : ' pas de groupe';
    text += ' - ' + demo.contrats.length + ' contrats\n';
  }
  if (db.demarcheurs.size === 0) text += 'Aucun demarcheur enregistre.';
  bot.sendMessage(message.chat.id, text);
});

console.log('Inner Circle Bot demarre');
console.log('Demarcheurs:', db.demarcheurs.size);
console.log('Contrats:', db.contrats.length);
console.log('En attente de messages...');
