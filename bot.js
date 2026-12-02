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
// /start — Menu principal
// ========================================
bot.onText(/\/start/, async (m) => {
  if (m.chat.type !== 'private') return;

  // Verifier si deja enregistre
  let isRegistered = false;
  for (const [k, d] of db.demarcheurs) {
    if (d.tgId === m.from.id) { isRegistered = true; break; }
  }

  if (isRegistered) {
    bot.sendMessage(m.chat.id, 'Bienvenue ' + m.from.first_name + ' !\n\nTon espace demarcheur est actif.', {
      reply_markup: {
        keyboard: [
          [{ text: '/menu' }, { text: '/contrat' }],
          [{ text: '/stats' }, { text: '/aide' }]
        ],
        resize_keyboard: true,
        one_time_keyboard: false
      }
    });
  } else {
    bot.sendMessage(m.chat.id,
      'Bienvenue sur Inner Circle !\n\n' +
      'Pour activer ton espace demarcheur, envoie ta cle d acces.\n\n' +
      'Format : IC-DEM-XXXXXXXX\n\n' +
      'Tu n as pas de cle ? Contacte @' + config.ADMIN_USERNAME);
  }
});

// ========================================
// /menu — Afficher les commandes
// ========================================
bot.onText(/\/menu/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id,
    'COMMANDES DISPONIBLES\n\n' +
    '/menu - Ce menu\n' +
    '/contrat - Envoyer un contrat\n' +
    '/modele - Voir le modele de contrat\n' +
    '/special - Faire une demande speciale\n' +
    '/remuneration - Ta remuneration\n' +
    '/inscription - Inscrire un influenceur sur Celsius\n' +
    '/process - Comment ca marche apres l envoi\n' +
    '/aide - Aide et astuces\n' +
    '/macle - Voir ta cle d acces');
});

// ========================================
// ENREGISTREMENT — Detection de cle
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
      bot.sendMessage(m.chat.id, 'Tu es deja enregistre avec cette cle. Envoie /menu pour voir les commandes.');
    } else {
      bot.sendMessage(m.chat.id, 'Cette cle est deja utilisee par un autre demarcheur.');
    }
    return;
  }

  bot.sendMessage(m.chat.id, 'Verification de ta cle...');

  try {
    // Creer le topic dans le forum si configure
    let topicId = null;
    if (config.FORUM_GROUP_ID) {
      try {
        const topic = await bot.createForumTopic(config.FORUM_GROUP_ID, firstName + ' - ' + key.slice(-4), { icon_color: 7322096 });
        topicId = topic.message_thread_id;
      } catch (e) {
        console.error('[TOPIC] Erreur:', e.message);
      }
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

    // Message de bienvenue complet
    bot.sendMessage(m.chat.id,
      'Cle validee ! Bienvenue ' + firstName + ' !\n\n' +
      'Ton espace demarcheur est maintenant actif.\n' +
      'Cle : ' + key + '\n\n' +
      'Voici tes commandes :\n\n' +
      '/menu - Toutes les commandes\n' +
      '/contrat - Envoyer un contrat\n' +
      '/remuneration - Ta remuneration\n' +
      '/aide - Aide et astuces\n\n' +
      'Commence par lire /aide puis envoie ton premier contrat avec /contrat', {
      reply_markup: {
        keyboard: [
          [{ text: '/menu' }, { text: '/contrat' }],
          [{ text: '/remuneration' }, { text: '/aide' }]
        ],
        resize_keyboard: true
      }
    });

    // Welcome dans le topic forum
    if (topicId && config.FORUM_GROUP_ID) {
      try {
        await bot.sendMessage(config.FORUM_GROUP_ID, 'Nouveau demarcheur : ' + firstName + ' (@' + (username || '?') + ')\nCle : ' + key, { message_thread_id: topicId });
      } catch (e) { console.error('[TOPIC] Welcome err:', e.message); }
    }

    // Notifier admin
    bot.sendMessage(config.ADMIN_ID,
      'Nouveau demarcheur !\n\n' +
      'Nom : ' + firstName + '\n' +
      'Username : @' + (username || 'aucun') + '\n' +
      'Cle : ' + key + '\n' +
      'ID : ' + userId + '\n' +
      'Topic : ' + (topicId || 'pas de forum'));

  } catch (err) {
    console.error('[ERREUR]', err);
    bot.sendMessage(m.chat.id, 'Erreur. Reessaie ou contacte @' + config.ADMIN_USERNAME);
  }
});

// ========================================
// /contrat — Demarrer l envoi d un contrat
// ========================================
bot.onText(/\/contrat/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id,
    'ENVOYER UN CONTRAT\n\n' +
    'Copie et remplis ce modele, puis renvoie-le ici :\n\n' +
    'Influenceur\n' +
    'Telegram personnel : @\n' +
    'Email Celsius Partner :\n' +
    'Pseudo Celsius Partner :\n' +
    'Reseaux sociaux (liens) :\n' +
    'Pays et langue de l audience :\n\n' +
    'Conditions\n' +
    'CPA :\n' +
    'RevShare :\n\n' +
    'Verifie bien que :\n' +
    '- Le profil n est pas deja inscrit sur Celsius\n' +
    '- CPA + RevShare ne depasse pas 70 + 40%\n' +
    '- Sinon utilise /special');
});

// ========================================
// /special — Demande speciale
// ========================================
bot.onText(/\/special/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id,
    'DEMANDE SPECIALE\n\n' +
    'Si l influenceur demande plus de 70 EUR CPA + 40% RevShare.\n' +
    'Ta part sera de 5 EUR de CPA par FTD (au lieu de 10 EUR).\n\n' +
    'Copie et remplis ce modele :\n\n' +
    'DEMANDE SPECIALE\n\n' +
    'Influenceur\n' +
    'Telegram personnel : @\n' +
    'Email Celsius Partner :\n' +
    'Pseudo Celsius Partner :\n' +
    'Reseaux sociaux (liens) :\n' +
    'Pays et langue :\n' +
    'Nombre d abonnes :\n' +
    'Taux d engagement :\n\n' +
    'Conditions demandees\n' +
    'CPA :\n' +
    'RevShare :\n\n' +
    'Justification :');
});

// ========================================
// /modele — Juste le modele a copier
// ========================================
bot.onText(/\/modele/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id,
    'Influenceur\n' +
    'Telegram personnel : @\n' +
    'Email Celsius Partner :\n' +
    'Pseudo Celsius Partner :\n' +
    'Reseaux sociaux (liens) :\n' +
    'Pays et langue de l audience :\n\n' +
    'Conditions\n' +
    'CPA :\n' +
    'RevShare :');
});

// ========================================
// /remuneration
// ========================================
bot.onText(/\/remuneration/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id, msg.remunerationMessage());
});

// ========================================
// /inscription — Inscrire un influenceur
// ========================================
bot.onText(/\/inscription/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id, msg.inscriptionMessage());
});

// ========================================
// /process — Apres l envoi
// ========================================
bot.onText(/\/process/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id, msg.apresEnvoiMessage());
});

// ========================================
// /aide
// ========================================
bot.onText(/\/aide/, async (m) => {
  if (m.chat.type !== 'private') return;
  bot.sendMessage(m.chat.id, msg.aideMessage());
});

// ========================================
// /macle — Voir sa cle
// ========================================
bot.onText(/\/macle/, async (m) => {
  if (m.chat.type !== 'private') return;
  for (const [k, d] of db.demarcheurs) {
    if (d.tgId === m.from.id) {
      bot.sendMessage(m.chat.id, 'Ta cle : ' + k + '\nEnregistre le : ' + d.createdAt.split('T')[0]);
      return;
    }
  }
  bot.sendMessage(m.chat.id, 'Tu n es pas encore enregistre. Envoie ta cle IC-DEM-XXXXXXXX');
});

// ========================================
// DETECTION CONTRAT (message prive)
// ========================================
bot.on('message', async (m) => {
  if (!m.text) return;
  if (m.text.startsWith('/')) return;

  const text = m.text;

  // Detection dans les messages prives
  if (m.chat.type === 'private' && text.includes('Influenceur') && text.includes('Telegram personnel') && text.includes('CPA')) {
    let demoKey = null;
    let demo = null;
    for (const [k, d] of db.demarcheurs) {
      if (d.tgId === m.from.id) { demoKey = k; demo = d; break; }
    }
    if (!demo) {
      bot.sendMessage(m.chat.id, 'Tu n es pas enregistre. Envoie d abord ta cle IC-DEM-XXXXXXXX');
      return;
    }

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

    if (!contratData.telegram) {
      bot.sendMessage(m.chat.id, 'Il manque le Telegram personnel de l influenceur. Corrige et renvoie.');
      return;
    }

    const contrat = {
      id: Date.now(),
      demarcheurKey: demoKey,
      demarcheurName: demo.name,
      data: contratData,
      status: 'envoye',
      topicId: demo.topicId,
      createdAt: new Date().toISOString()
    };
    db.contrats.push(contrat);
    saveDB();

    bot.sendMessage(m.chat.id,
      'Contrat envoye !\n\n' +
      'Influenceur : ' + contratData.telegram + '\n' +
      'Type : ' + (isSpecial ? 'Demande speciale (CPA 5 EUR)' : 'Standard (CPA 10 EUR)') + '\n\n' +
      'Tu seras notifie a chaque etape :\n' +
      '1. Recu\n' +
      '2. Verifie\n' +
      '3. Valide ou refuse');

    // Envoyer dans le topic forum
    if (demo.topicId && config.FORUM_GROUP_ID) {
      try {
        await bot.sendMessage(config.FORUM_GROUP_ID,
          'Contrat de ' + demo.name + ' (@' + (demo.tgUsername || '') + ')\n' +
          'Cle : ' + demoKey + '\n\n' + text,
          { message_thread_id: demo.topicId });
      } catch (e) { console.error('[TOPIC]', e.message); }
    }

    // Envoyer dans agence-ZAC
    if (config.AGENCE_ZAC_ID) {
      const formatted = msg.formatContractForAgence(contratData, demo.tgUsername, '');
      try {
        await bot.sendMessage(config.AGENCE_ZAC_ID,
          'Nouveau contrat de ' + demo.name + ' (@' + (demo.tgUsername || '') + ')\nCle : ' + demoKey + '\n\n' + formatted);
      } catch (e) {
        console.error('[AGENCE]', e.message);
        bot.sendMessage(config.ADMIN_ID, 'Erreur envoi agence-ZAC: ' + e.message);
      }
    }
  }

  // Detection dans le forum group (topics)
  if (m.chat.type !== 'private' && m.message_thread_id && text.includes('Influenceur') && text.includes('Telegram personnel') && text.includes('CPA')) {
    if (config.AGENCE_ZAC_ID && m.chat.id.toString() === config.AGENCE_ZAC_ID.toString()) return;

    let demoKey = null;
    let demo = null;
    for (const [k, d] of db.demarcheurs) {
      if (d.topicId && d.topicId === m.message_thread_id) { demoKey = k; demo = d; break; }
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
      topicId: m.message_thread_id,
      createdAt: new Date().toISOString()
    };
    db.contrats.push(contrat);
    saveDB();

    bot.sendMessage(m.chat.id, 'Contrat detecte et envoye en validation.', { message_thread_id: m.message_thread_id });

    // Notifier le demarcheur en prive
    bot.sendMessage(demo.tgId, 'Ton contrat pour ' + (contratData.telegram || 'inconnu') + ' a ete envoye en validation.');

    if (config.AGENCE_ZAC_ID) {
      const formatted = msg.formatContractForAgence(contratData, demo.tgUsername, '');
      try {
        await bot.sendMessage(config.AGENCE_ZAC_ID,
          'Nouveau contrat de ' + demo.name + '\nCle : ' + demoKey + '\n\n' + formatted);
      } catch (e) { console.error('[AGENCE]', e.message); }
    }
  }
});

// ========================================
// RELAI AGENCE-ZAC → Notifications
// ========================================
bot.on('message', async (m) => {
  if (!config.AGENCE_ZAC_ID) return;
  if (m.chat.id.toString() !== config.AGENCE_ZAC_ID.toString()) return;
  if (!m.text) return;

  const text = m.text;
  let pseudo = null;
  let statusType = null;

  if (text.includes('Contrat de') && text.includes('recu')) {
    const match = text.match(/Contrat de (.+?) recu/);
    if (match) { pseudo = match[1]; statusType = 'recu'; }
  } else if (text.includes('Contrat de') && text.includes('verifie')) {
    const match = text.match(/Contrat de (.+?) verifie/);
    if (match) { pseudo = match[1]; statusType = 'verifie'; }
  } else if (text.includes('VALIDE') && text.includes('contrat')) {
    const match = text.match(/VALIDE[\\s:]*(.+?)[\\ n\\r]/);
    if (match) { pseudo = match[1].trim(); statusType = 'valide'; }
  }

  if (!pseudo || !statusType) return;

  const contrat = db.contrats.find(c => c.data && c.data.telegram && c.data.telegram.includes(pseudo));
  if (!contrat) return;

  // Trouver le demarcheur
  const demo = db.demarcheurs.get(contrat.demarcheurKey);
  if (!demo) return;

  // Notifier en prive
  if (statusType === 'recu') {
    bot.sendMessage(demo.tgId, 'Contrat de ' + pseudo + ' recu ! Il part en validation.');
    contrat.status = 'en validation';
  } else if (statusType === 'verifie') {
    bot.sendMessage(demo.tgId, 'Contrat de ' + pseudo + ' verifie ! Envoye a Celsius pour creation du compte.');
    contrat.status = 'verifie';
  } else if (statusType === 'valide') {
    bot.sendMessage(demo.tgId,
      'CONTRAT VALIDE : ' + pseudo + ' !\n\n' +
      'Celsius a cree son compte. Previens ton profil maintenant :\n\n' +
      'Copie ce message et envoie-le a l influenceur :');
    bot.sendMessage(demo.tgId,
      'Bonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter ici sur Telegram pour t envoyer ton lien d affiliation et toutes les infos pour la suite.');
    contrat.status = 'valide';
  }

  // Aussi dans le topic forum
  if (demo.topicId && config.FORUM_GROUP_ID) {
    try {
      const msgs = { recu: 'Recu en validation', verifie: 'Verifie, envoye a Celsius', valide: 'VALIDE !' };
      await bot.sendMessage(config.FORUM_GROUP_ID, pseudo + ' : ' + msgs[statusType], { message_thread_id: demo.topicId });
    } catch (e) {}
  }

  saveDB();
});

// ========================================
// COMMANDES ADMIN (toi uniquement)
// ========================================
bot.onText(/\/reset/, async (m) => {
  if (m.from.id !== config.ADMIN_ID) return;
  db.demarcheurs.clear();
  db.contrats = [];
  saveDB();
  bot.sendMessage(m.chat.id, 'Base videe. Tous les demarcheurs et contrats supprimes.');
});

bot.onText(/\/removekey (.+)/, async (m, match) => {
  if (m.from.id !== config.ADMIN_ID) return;
  const key = match[1].trim().toUpperCase();
  if (db.demarcheurs.has(key)) {
    db.demarcheurs.delete(key);
    saveDB();
    bot.sendMessage(m.chat.id, 'Cle ' + key + ' supprimee.');
  } else {
    bot.sendMessage(m.chat.id, 'Cle ' + key + ' non trouvee.');
  }
});

bot.onText(/\/stats/, async (m) => {
  if (m.from.id !== config.ADMIN_ID && m.chat.type !== 'private') return;

  // Si c est un demarcheur qui demande ses stats
  if (m.from.id !== config.ADMIN_ID) {
    let demoKey = null;
    for (const [k, d] of db.demarcheurs) {
      if (d.tgId === m.from.id) { demoKey = k; break; }
    }
    if (!demoKey) { bot.sendMessage(m.chat.id, 'Tu n es pas enregistre.'); return; }
    const mesContrats = db.contrats.filter(c => c.demarcheurKey === demoKey);
    const valides = mesContrats.filter(c => c.status === 'valide').length;
    bot.sendMessage(m.chat.id,
      'Tes stats :\n\n' +
      'Contrats envoyes : ' + mesContrats.length + '\n' +
      'Valides : ' + valides + '\n' +
      'En cours : ' + (mesContrats.length - valides) + '\n' +
      'Gains estimes : ' + (valides * 10) + ' EUR');
    return;
  }

  // Stats admin
  const totalDemo = db.demarcheurs.size;
  const totalContrats = db.contrats.length;
  const valides = db.contrats.filter(c => c.status === 'valide').length;
  bot.sendMessage(m.chat.id,
    'Stats Inner Circle\n\n' +
    'Demarcheurs : ' + totalDemo + '\n' +
    'Contrats : ' + totalContrats + '\n' +
    'Valides : ' + valides + '\n' +
    'En cours : ' + (totalContrats - valides));
});

bot.onText(/\/list/, async (m) => {
  if (m.from.id !== config.ADMIN_ID) return;
  let text = 'Demarcheurs :\n\n';
  for (const [key, demo] of db.demarcheurs) {
    const contrats = db.contrats.filter(c => c.demarcheurKey === key).length;
    text += '- ' + demo.name + ' @' + (demo.tgUsername || '?') + ' | ' + key + ' | ' + contrats + ' contrats\n';
  }
  if (db.demarcheurs.size === 0) text += 'Aucun.';
  bot.sendMessage(m.chat.id, text);
});

bot.onText(/\/broadcast (.+)/, async (m, match) => {
  if (m.from.id !== config.ADMIN_ID) return;
  const message = match[1];
  let sent = 0;
  for (const [k, d] of db.demarcheurs) {
    try {
      await bot.sendMessage(d.tgId, 'Message de Inner Circle :\n\n' + message);
      sent++;
    } catch (e) {}
  }
  bot.sendMessage(m.chat.id, 'Message envoye a ' + sent + ' demarcheurs.');
});

// ========================================
// DEMARRAGE
// ========================================
if (config.FORUM_GROUP_ID) {
  bot.getChat(config.FORUM_GROUP_ID).then(chat => {
    console.log('[FORUM] Connecte : ' + chat.title);
  }).catch(e => {
    console.log('[FORUM] Non connecte : ' + e.message);
  });
}

console.log('Inner Circle Bot demarre');
console.log('Demarcheurs : ' + db.demarcheurs.size);
console.log('Contrats : ' + db.contrats.length);
