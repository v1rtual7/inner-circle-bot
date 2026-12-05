// =====================================================================
//  Espace demarcheur dans Telegram : commandes simples + rappels automatiques
// =====================================================================
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const JOUR = 24 * 3600 * 1000;

// ---------- Les commandes (une par page de l'espace sur le site) ----------
const PAGES = [
  { cmd: 'formation', menu: 'Ta formation en audio', ancre: 'formation', bouton: '🎓 Ouvrir la formation',
    texte: (n) => `🎓 <b>TA FORMATION</b>\n\n11 petits modules en audio, environ 20 minutes au total.\nTu y apprends : ton rôle, comment tu es payé, comment trouver et convaincre un influenceur.\n\n👉 Fais-la en entier une fois, ${esc(n)}. Tout le reste devient facile.` },
  { cmd: 'scripts', menu: 'Messages prêts à envoyer', ancre: 'scripts', bouton: '💬 Voir les messages prêts',
    texte: () => `💬 <b>MESSAGES PRÊTS À ENVOYER</b>\n\n25 réponses rapides, dans l'ordre de la conversation : /approche, /cpa, /revshare, /inscription…\nTu cliques « Copier », tu colles.\n\n⭐ Avec Telegram Premium, enregistre-les dans Réponses rapides : tu tapes /cpa et le message part tout seul. Le mode d'emploi est sur la page.` },
  { cmd: 'assistant', menu: 'Assistant IA pour répondre', ancre: 'assistant', bouton: '🤖 Ouvrir l\'assistant',
    texte: () => `🤖 <b>TON ASSISTANT IA</b>\n\nUn influenceur t'a répondu et tu ne sais pas quoi dire ?\nColle son message, l'assistant te donne la réponse à envoyer.` },
  { cmd: 'gains', menu: 'Tes gains et tes paiements', ancre: 'dashboard', bouton: '💰 Voir mes gains',
    texte: () => `💰 <b>TES GAINS</b>\n\nTu touches <b>10 € pour chaque joueur</b> qui fait son premier dépôt chez un de tes influenceurs (5 € sur une demande spéciale).\n\n🗓 Paiement entre le <b>5 et le 10</b> de chaque mois, en crypto.` },
  { cmd: 'simulateur', menu: 'Calculer combien tu peux gagner', ancre: 'outils', bouton: '🧮 Ouvrir le simulateur',
    texte: () => `🧮 <b>SIMULATEUR</b>\n\nBouge 2 curseurs (nombre d'influenceurs, joueurs par influenceur) et vois combien tu peux gagner par mois.` },
  { cmd: 'aide', menu: 'Règles et méthode', ancre: 'aide', bouton: '❓ Ouvrir l\'aide',
    texte: () => `❓ <b>AIDE</b>\n\nLa méthode en 3 étapes, les règles à respecter et les erreurs à éviter.\n\nUne question ? Écris-la directement ici, dans ton groupe.` }
];

const LISTE_COMMANDES = [
  '📋 <b>TES COMMANDES</b>', '',
  '/contrat : envoyer un contrat',
  '/formation : ta formation en audio',
  '/scripts : messages prêts à envoyer',
  '/assistant : l\'IA qui t\'aide à répondre',
  '/gains : tes gains et paiements',
  '/simulateur : calculer tes gains',
  '/aide : règles et méthode',
  '/menu : le menu complet'
].join('\n');

// ---------- Les rappels ----------
// Chaque rappel : quand il part, et son message. Envoyes dans le groupe du demarcheur, entre 10 h et 20 h (Paris).
const RAPPELS = {
  inactif: (n, jours) => `👋 Salut ${esc(n)} !\n\nÇa fait <b>${jours} jours</b> que tu n'as pas envoyé de contrat. Tout va bien ?\n\n💡 Le plus dur, c'est le premier message. Tape /scripts : l'IA te l'écrit en 10 secondes.\n\nQuand un influenceur dit oui : /contrat`,
  inactif2: (n) => `🔥 ${esc(n)}, petit rappel : chaque influenceur que tu fais signer peut te rapporter <b>chaque mois</b>, tant que ses joueurs déposent.\n\nObjectif simple cette semaine : <b>contacter 10 profils</b>. Un seul oui suffit pour lancer la machine.\n\n/scripts pour les messages · /assistant si on te répond`,
  formation: (n) => `🎓 ${esc(n)}, as-tu fait ta formation ?\n\n20 minutes en audio, et tu sais exactement quoi dire aux influenceurs.\n\n👉 /formation`,
  lundi: (n) => `☀️ <b>Nouvelle semaine, ${esc(n)} !</b>\n\nTon objectif de la semaine : <b>1 contrat signé</b>.\n\n1️⃣ Repère 10 influenceurs sport ou pronos\n2️⃣ Envoie-leur un message (/scripts)\n3️⃣ Un oui ? Envoie le contrat (/contrat)`,
  paiement: (n) => `💳 ${esc(n)}, les paiements arrivent <b>entre le 5 et le 10</b>.\n\nVérifie que ton adresse crypto est bien enregistrée (bouton 💰 Rémunération du /menu). Sans adresse, on ne peut pas te payer.`,
  suiviProfil: (n, profil) => `📣 ${esc(n)}, ton profil <b>${esc(profil)}</b> a été validé il y a 3 jours.\n\nIl a commencé à partager son lien ? Un petit message pour le motiver, ça change tout : plus il poste, plus tu gagnes.`,
  bilanMois: (n, envoyes, valides) => `📊 <b>Ton mois en bref, ${esc(n)}</b>\n\nContrats envoyés : <b>${envoyes}</b>\nContrats validés : <b>${valides}</b>\n\n${valides ? 'Bravo, continue comme ça 💪' : 'Ce mois-ci, on vise ton premier contrat validé. Tu as tous les outils : /scripts et /assistant.'}\n\nTes gains détaillés : /gains`
};

function heureParis(d = new Date()) {
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', weekday: 'long', day: 'numeric', hour12: false }).formatToParts(d);
  const v = (t) => (p.find(x => x.type === t) || {}).value;
  return { heure: parseInt(v('hour'), 10), jour: v('weekday'), date: parseInt(v('day'), 10) };
}

module.exports = function installerEspace({ bot, db, saveDB, config, msg, boutonApp }) {
  const lien = (ancre) => config.SITE_URL + '#' + ancre;

  function trouverDemo(m) {
    for (const [k, d] of db.demarcheurs) {
      if (m.chat.type === 'private' ? d.tgId === m.from.id : (d.groupId && String(d.groupId) === String(m.chat.id))) return { demo: d, key: k };
    }
    return null;
  }
  const autorise = (m) => trouverDemo(m) || m.from.id === config.ADMIN_ID;
  const prenom = (m) => { const t = trouverDemo(m); return t ? t.demo.name : (m.from.first_name || ''); };

  // ---- commandes vers les pages du site ----
  for (const p of PAGES) {
    bot.onText(new RegExp('^\\/' + p.cmd + '(@\\w+)?$', 'i'), (m) => {
      if (!autorise(m)) return;
      bot.sendMessage(m.chat.id, p.texte(prenom(m)), {
        parse_mode: 'HTML', disable_web_page_preview: true,
        reply_markup: { inline_keyboard: [[{ text: p.bouton, url: lien(p.ancre) }]] }
      });
    });
  }
  bot.onText(/^\/contrat(@\w+)?$/i, (m) => {
    if (!autorise(m)) return;
    const b = boutonApp(m.chat);
    const ligne = b ? [Object.assign({ text: '📤 Envoyer un contrat' }, b('c')), Object.assign({ text: '⭐ Demande spéciale' }, b('s'))]
                    : [{ text: '📤 Envoyer un contrat', callback_data: 'contrat_message' }];
    bot.sendMessage(m.chat.id, '📤 <b>ENVOYER UN CONTRAT</b>\n\nL\'influenceur a dit oui ? Appuie sur le bouton, remplis le formulaire, c\'est envoyé.\n\n<i>Il demande plus que 70 € + 40 % ? Choisis « Demande spéciale ».</i>', { parse_mode: 'HTML', reply_markup: { inline_keyboard: [ligne] } });
  });
  bot.onText(/^\/(commandes|aidebot|help)(@\w+)?$/i, (m) => {
    if (!autorise(m)) return;
    bot.sendMessage(m.chat.id, LISTE_COMMANDES, { parse_mode: 'HTML' });
  });

  // menu des commandes visible quand on tape "/" dans un groupe
  bot.setMyCommands([
    { command: 'contrat', description: 'Envoyer un contrat' },
    ...PAGES.map(p => ({ command: p.cmd, description: p.menu })),
    { command: 'menu', description: 'Le menu complet' }
  ], { scope: { type: 'all_group_chats' } }).catch(() => {});

  // ---------- Rappels ----------
  db.reglages = db.reglages || {};
  const actif = () => db.reglages.rappels === true;

  function derniersContrats(key) { return db.contrats.filter(c => c.demarcheurKey === key && !c.test); }

  async function envoyer(demo, type, texte) {
    try {
      await bot.sendMessage(demo.groupId, texte, { parse_mode: 'HTML', disable_web_page_preview: true });
      demo.rappels = demo.rappels || {};
      demo.rappels[type] = Date.now();
      return true;
    } catch (e) { console.error('[RAPPEL]', demo.name, e.message); return false; }
  }

  async function tour() {
    if (!actif()) return;
    const P = heureParis();
    if (P.heure < 10 || P.heure >= 20) return;          // jamais la nuit
    const maintenant = Date.now();
    let modif = false;
    for (const [key, d] of db.demarcheurs) {
      if (!d.groupId) continue;
      const R = d.rappels || {};
      const depuis = (t) => R[t] ? maintenant - R[t] : Infinity;
      const actifDepuis = d.createdAt ? maintenant - new Date(d.createdAt).getTime() : 0;
      const contrats = derniersContrats(key);
      const dernier = contrats.length ? Math.max(...contrats.map(c => c.id)) : (d.createdAt ? new Date(d.createdAt).getTime() : maintenant);
      const sansContrat = Math.floor((maintenant - dernier) / JOUR);

      // 1. pas de contrat depuis 7 jours (puis tous les 7 jours, en alternant 2 messages)
      if (sansContrat >= 7 && depuis('inactif') >= 7 * JOUR && depuis('inactif2') >= 7 * JOUR) {
        const second = (R.nbInactif || 0) % 2 === 1;
        if (await envoyer(d, second ? 'inactif2' : 'inactif', second ? RAPPELS.inactif2(d.name) : RAPPELS.inactif(d.name, sansContrat))) { d.rappels.nbInactif = (R.nbInactif || 0) + 1; modif = true; continue; }
      }
      // 2. formation : 1 jour apres l'activation, une seule fois
      if (actifDepuis >= JOUR && actifDepuis < 4 * JOUR && !R.formation) { if (await envoyer(d, 'formation', RAPPELS.formation(d.name))) { modif = true; continue; } }
      // 3. lundi matin : objectif de la semaine
      if (P.jour === 'lundi' && P.heure >= 10 && depuis('lundi') > 5 * JOUR) { if (await envoyer(d, 'lundi', RAPPELS.lundi(d.name))) { modif = true; continue; } }
      // 4. le 4 du mois : adresse crypto pour le paiement
      if (P.date === 4 && depuis('paiement') > 20 * JOUR) { if (await envoyer(d, 'paiement', RAPPELS.paiement(d.name))) { modif = true; continue; } }
      // 5. le 1er du mois : bilan du mois precedent
      if (P.date === 1 && depuis('bilanMois') > 20 * JOUR) {
        const debut = new Date(); debut.setMonth(debut.getMonth() - 1); debut.setDate(1); debut.setHours(0, 0, 0, 0);
        const duMois = contrats.filter(c => c.id >= debut.getTime() && c.id < debut.getTime() + 32 * JOUR);
        if (await envoyer(d, 'bilanMois', RAPPELS.bilanMois(d.name, duMois.length, duMois.filter(c => c.status === 'valide').length))) { modif = true; continue; }
      }
      // 6. profil valide il y a 3 jours : pousser le demarcheur a motiver son influenceur
      for (const c of contrats) {
        if (c.status === 'valide' && c.valideAt && maintenant - c.valideAt >= 3 * JOUR && !c.suiviEnvoye) {
          c.suiviEnvoye = true;
          if (await envoyer(d, 'suiviProfil', RAPPELS.suiviProfil(d.name, c.data.telegram))) { modif = true; break; }
        }
      }
    }
    // Pour Zak : contrats bloques depuis plus de 3 jours sans reponse de JamBot
    const groupeZak = db.reglages.contratsGroupId || process.env.CONTRATS_GROUP_ID || config.ADMIN_ID;
    const bloques = db.contrats.filter(c => !c.test && c.status === 'envoye' && maintenant - c.id > 3 * JOUR && !c.alerteBloque);
    if (bloques.length) {
      bloques.forEach(c => { c.alerteBloque = true; });
      try { await bot.sendMessage(groupeZak, '⏳ <b>Contrats sans réponse depuis plus de 3 jours</b>\n\n' + bloques.map(c => `• ${esc(c.data.telegram)} (de ${esc(c.demarcheurName)}) · #C${c.id}`).join('\n') + '\n\nRelance JamBot ou utilise les boutons de statut.', { parse_mode: 'HTML' }); } catch (e) {}
      modif = true;
    }
    if (modif) saveDB();
  }
  setInterval(() => tour().catch(e => console.error('[RAPPELS]', e.message)), 30 * 60 * 1000);
  setTimeout(() => tour().catch(() => {}), 60 * 1000);

  // ---------- Commandes admin ----------
  bot.onText(/^\/rappels(?:@\w+)?(?:\s+(on|off))?$/i, (m, match) => {
    if (m.from.id !== config.ADMIN_ID) return;
    if (match[1]) { db.reglages.rappels = match[1].toLowerCase() === 'on'; saveDB(); }
    bot.sendMessage(m.chat.id, `🔔 Rappels automatiques : <b>${actif() ? 'ACTIVÉS' : 'DÉSACTIVÉS'}</b>\n\n/rappels on · /rappels off\n/simulation : voir tous les rappels ici, en vrai`, { parse_mode: 'HTML' });
  });
  // Simulation : envoie ici, a Zak, chaque rappel exactement comme un demarcheur le recevrait
  bot.onText(/^\/simulation(@\w+)?$/i, async (m) => {
    if (m.from.id !== config.ADMIN_ID) return;
    const n = 'Momo';
    const exemples = [
      ['Pas de contrat depuis 7 jours', RAPPELS.inactif(n, 7)],
      ['Pas de contrat depuis 14 jours (2e rappel)', RAPPELS.inactif2(n)],
      ['Le lendemain de son activation', RAPPELS.formation(n)],
      ['Chaque lundi à 10 h', RAPPELS.lundi(n)],
      ['Le 4 de chaque mois', RAPPELS.paiement(n)],
      ['3 jours après un contrat validé', RAPPELS.suiviProfil(n, '@kevpronos')],
      ['Le 1er de chaque mois', RAPPELS.bilanMois(n, 3, 1)]
    ];
    await bot.sendMessage(m.chat.id, '🧪 <b>SIMULATION DES RAPPELS</b>\nVoici exactement ce que reçoit un démarcheur (exemple : « Momo »). Rien n\'est envoyé aux démarcheurs.', { parse_mode: 'HTML' });
    for (const [quand, texte] of exemples) {
      await bot.sendMessage(m.chat.id, `<i>⏰ ${quand}</i>\n━━━━━━━━━━━━━━\n${texte}`, { parse_mode: 'HTML', disable_web_page_preview: true });
    }
    await bot.sendMessage(m.chat.id, `Rappels actuellement <b>${actif() ? 'activés' : 'désactivés'}</b>. Pour les lancer : /rappels on`, { parse_mode: 'HTML' });
  });

  return { tour, RAPPELS, PAGES };
};
