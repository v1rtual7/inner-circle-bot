const config = require('./config');

// Tous les messages sont envoyés en HTML (parse_mode: 'HTML').
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const LINE = '━━━━━━━━━━━━━━━━━━━━';

function welcomeMessage(demarcheurName) {
  return [
    '🌟 <b>ESPACE APPORTEUR</b>',
    LINE,
    '',
    `Bienvenue <b>${esc(demarcheurName)}</b> dans ton espace démarcheur Inner Circle.`,
    '',
    '<b>Le principe</b>',
    'Tu trouves des influenceurs, tu négocies un contrat avec eux et tu nous l’envoies. On s’occupe du reste : vérification, création de compte, suivi. Toi, tu touches ta commission.',
    '',
    '<b>Les règles d’or</b>',
    '• Vérifie que le profil n’est pas déjà inscrit avant d’envoyer',
    '• Contrat total : <b>70 € CPA + 40 % RevShare</b> maximum',
    '• Au-delà → <b>demande spéciale</b> obligatoire',
    '• Qualité &gt; quantité : 1 bon deal vaut mieux que 5 deals morts',
    '',
    '<b>Envoyer un contrat</b>',
    'Appuie sur <i>Envoyer un contrat</i> : un formulaire s’ouvre, tu le remplis et tu l’envoies en un clic.',
    LINE
  ].join('\n');
}

// boutonApp(mode) renvoie le bouton qui ouvre la mini-app ('c' = contrat, 's' = demande spéciale).
// Sans mini-app configurée, on garde les anciens modèles à copier.
function welcomeKeyboard(boutonApp) {
  const b = (mode, texte, repli) => (boutonApp && boutonApp(mode)) ? Object.assign({ text: texte }, boutonApp(mode)) : { text: texte, callback_data: repli };
  return {
    inline_keyboard: [
      [b('c', '📤 Envoyer un contrat', 'contrat_message'), b('s', '⭐ Demande spéciale', 'demande_message')],
      [{ text: '💰 Rémunération', callback_data: 'remuneration' }, { text: '📝 Inscription Celsius', callback_data: 'inscription' }],
      [{ text: '📨 Après l’envoi', callback_data: 'apres_envoi' }, { text: '💡 Aide et astuces', callback_data: 'aide' }]
    ]
  };
}

// Bouton sous chaque section pour revenir au menu
function backKeyboard() {
  return { inline_keyboard: [[{ text: '↩️ Menu', callback_data: 'menu' }]] };
}

function remunerationMessage() {
  return [
    '💰 <b>TA RÉMUNÉRATION</b>',
    LINE,
    '',
    '<b>Ton CPA : 10 € par FTD éligible</b> de l’influenceur.',
    'Peu importe le deal négocié avec lui, ta part est fixe :',
    '',
    '• Influenceur 50 € CPA + 20 % RS → <b>toi 10 € / FTD</b>',
    '• Influenceur 60 € CPA + 30 % RS → <b>toi 10 € / FTD</b>',
    '• Influenceur 40 € CPA seul → <b>toi 10 € / FTD</b>',
    '',
    'Au-delà de 70-40 : <b>demande spéciale</b>. Si elle est acceptée, ta part est de <b>5 € / FTD</b>, sans RevShare.',
    '',
    '🗓 <b>Quand :</b> entre le 5 et le 10 de chaque mois',
    '💳 <b>Comment :</b> en crypto, à l’adresse que tu enregistres ici :',
    '',
    '<pre>Crypto : \nRéseau : \nAdresse : </pre>',
    '<i>Appuie sur le bloc pour le copier, remplis-le et envoie-le ici.</i>'
  ].join('\n');
}

function inscriptionMessage() {
  return [
    '📝 <b>INSCRIPTION CELSIUS</b>',
    LINE,
    '',
    'Message à copier et envoyer à ton profil :',
    '',
    '<pre>Je te mets le guide pour créer et relier tes comptes',
    '',
    '1. Crée ton compte Celsius Casino :',
    'https://celsius.games/TXKLTDJdhd',
    '',
    '2. Crée ensuite ton compte Celsius Partner :',
    'https://celsiuspartner.com',
    '',
    'Important : mets exactement la même adresse email sur les deux comptes.',
    '',
    '3. Sur Celsius Partner : Paramètres → Attach Projects. Entre l’email de ton compte Celsius Casino, puis clique sur Attach.',
    '',
    '4. Quand c’est fait, envoie-moi l’email utilisé et ton pseudo ou identifiant Celsius Partner.</pre>',
    '',
    '<i>Appuie sur le bloc pour le copier.</i>'
  ].join('\n');
}

function apresEnvoiMessage() {
  return [
    '📨 <b>APRÈS L’ENVOI</b>',
    LINE,
    '',
    '<b>1. Vérification</b> — on contrôle le profil et les conditions.',
    '<b>2. Validation ou refus</b> — Celsius valide le contrat et crée le compte.',
    '<b>3. Contact</b> — un responsable contacte ton profil sur Telegram avec son lien.',
    '<b>4. Tu préviens ton profil</b> — avec le message que je t’envoie ici.',
    '',
    '🔔 Tu es notifié ici à chaque étape.'
  ].join('\n');
}

function aideMessage() {
  return [
    '💡 <b>AIDE ET ASTUCES</b>',
    LINE,
    '',
    '<b>Composer le contrat</b>',
    'Remplis toutes les lignes du modèle. Un contrat incomplet est bloqué.',
    '',
    '<b>Présenter Celsius</b>',
    'Casino et paris sportifs crypto, très fiable, paiements rapides. L’influenceur est payé en CPA et/ou RevShare, à vie sur ses joueurs.',
    '',
    '<b>Expliquer simplement</b>',
    '• <b>CPA</b> : montant fixe par nouveau joueur qui dépose 20 € minimum',
    '• <b>RevShare</b> : % des pertes nettes des joueurs, chaque mois',
    '',
    '<b>Erreurs à éviter</b>',
    '• Envoyer un profil déjà inscrit',
    '• Promettre des revenus garantis',
    '• Dépasser 70-40 sans demande spéciale'
  ].join('\n');
}

function contratMessageTemplate() {
  return [
    '📤 <b>ENVOYER UN CONTRAT</b>',
    LINE,
    '',
    'Avant d’envoyer, vérifie que le profil n’est <b>pas déjà inscrit</b> sur Celsius et que le contrat reste sous <b>70 € CPA + 40 % RS</b>.',
    '',
    'Copie ce modèle, remplis-le et envoie-le ici :',
    '',
    '<pre>Influenceur',
    'Telegram personnel : @',
    'Email Celsius Partner / Pseudo Celsius Partner : ',
    'Réseaux sociaux (liens) : ',
    'Pays et langue de l’audience : ',
    '',
    'Conditions de l’influenceur',
    'CPA : ',
    'RevShare : ',
    '',
    'Ta part',
    'CPA : 10 €</pre>',
    '',
    '<i>Appuie sur le bloc pour le copier.</i>'
  ].join('\n');
}

function demandeSpecialeTemplate() {
  return [
    '⭐ <b>DEMANDE SPÉCIALE</b>',
    LINE,
    '',
    'Si l’influenceur demande <b>plus de 70 € CPA + 40 % RevShare</b> au total, passe par une demande spéciale.',
    'Si elle est acceptée, ta part est de <b>5 € de CPA par FTD</b>.',
    '',
    'Copie ce modèle, remplis-le et envoie-le ici :',
    '',
    '<pre>DEMANDE SPECIALE',
    '',
    'Influenceur',
    'Telegram personnel : @',
    'Email Celsius Partner / Pseudo Celsius Partner : ',
    'Réseaux sociaux (liens) : ',
    'Pays et langue de l’audience : ',
    'Stats (FTD / mois, vues, abonnés) : ',
    '',
    'Conditions demandées par l’influenceur',
    'CPA : ',
    'RevShare : ',
    '',
    'Ta part',
    'CPA : 5 €</pre>',
    '',
    '<i>Appuie sur le bloc pour le copier.</i>'
  ].join('\n');
}

// Contrat total envoyé à Celsius : 80 € CPA + 40 % RevShare.
// "Ta part" = ce qui reste une fois les conditions de l'influenceur retirées.
const TOTAL_CPA = 80;
const TOTAL_RS = 40;
function num(v) {
  const m = String(v == null ? '' : v).replace(',', '.').match(/\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}
function fmtN(n) { return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','); }
function partAgence(data) {
  const cpa = num(data.cpa);
  const rs = num(data.revshare);
  return {
    cpa: cpa === null ? null : Math.max(0, TOTAL_CPA - cpa),
    rs: Math.max(0, TOTAL_RS - (rs === null ? 0 : rs)),
    depasse: (cpa !== null && cpa > TOTAL_CPA) || (rs !== null && rs > TOTAL_RS)
  };
}

function formatContractForAgence(data, demarcheurPseudo, demarcheurEmail) {
  const p = partAgence(data);
  return `Influenceur\nTelegram personnel : ${esc(data.telegram)}\nEmail Celsius Partner / Pseudo Celsius Partner : ${esc(data.emailCelsius)}\nRéseaux sociaux (liens) : ${esc(data.reseaux)}\nPays et langue de l’audience : ${esc(data.pays)}\n\nConditions de l’influenceur\nCPA : ${esc(data.cpa)}\nRevShare : ${esc(data.revshare)}\n\nTa part\nCPA : ${p.cpa === null ? '' : fmtN(p.cpa) + ' €'}\nRevShare : ${fmtN(p.rs)} %\nTon pseudo Celsius Partner : ${config.CELSIUS_PARTNER_PSEUDO}\nTon email Celsius Partner : ${config.CELSIUS_PARTNER_EMAIL}`;
}

function contratRecuMessage(pseudo) {
  return `✅ Contrat de <b>${esc(pseudo)}</b> reçu : il part en validation. Je te préviens à chaque étape.`;
}

function contratVerifieMessage(pseudo) {
  return `📤 Contrat de <b>${esc(pseudo)}</b> vérifié : envoyé à Celsius pour la création du compte.`;
}

function contratValideMessage(pseudo) {
  return `🎉 <b>CONTRAT VALIDÉ : ${esc(pseudo)}</b>\nCelsius a créé son compte et le contrat est enregistré.\n\n👉 Préviens ton profil maintenant : appuie sur le message juste en dessous pour le copier.`;
}

function messagePourProfil() {
  return 'Bonne nouvelle, ton contrat Celsius est validé ✅ Un responsable va te contacter ici sur Telegram : il t’enverra ton lien d’affiliation et toutes les informations pour la suite. C’est lui qui te suivra à partir de maintenant 👍';
}

// ---------- Mini-app ----------
function recapGroupe(c) {
  return [
    c.isSpecial ? '⭐ <b>Demande spéciale envoyée</b>' : '📤 <b>Contrat envoyé</b>',
    '',
    `👤 Profil : <b>${esc(c.telegram)}</b>${c.typeProfil ? ' · ' + esc(c.typeProfil) : ''}`,
    `🪪 Celsius Partner : ${esc(c.pseudoCelsius)}`,
    `💶 Conditions : <b>${esc(c.cpa)} € CPA + ${esc(c.revshare)} % RS</b>`,
    `💰 Ta part : <b>${esc(c.partDemarcheur)} € / FTD</b>`,
    c.nbFichiers ? `📎 ${c.nbFichiers} fichier(s) joint(s)` : null,
    '',
    '<i>Il part en vérification. Je te préviens ici à chaque étape.</i>'
  ].filter(l => l !== null).join('\n');
}

// Texte exact du modèle JamBot (agence-ZAC), rempli avec le contrat.
function texteJamBot(c) {
  const p = partAgence(c);
  const liens = String(c.reseaux || '').split(/\s*\n\s*/).filter(Boolean).join(' ');
  const tg = '@' + String(c.telegram || '').replace(/^@+/, '');
  if (c.isSpecial) {
    return [
      'Influenceur',
      `Telegram personnel : ${tg}`,
      `Réseaux sociaux (liens) : ${liens}`,
      `Pays et langue de l'audience : ${c.pays || ''}`,
      '',
      `Ce qu'il demande : ${c.cpa} € CPA + ${c.revshare} % RevShare${c.autres ? ' (' + c.autres + ')' : ''}`,
      `Ses anciennes conditions (plateforme, CPA, RevShare) : ${c.anciennes || ''}`,
      `Ses statistiques (FTD, dépôts, période) : ${c.stats || ''}`,
      `Pourquoi il vaut plus : ${c.pourquoi || ''}`,
      '',
      'Toi',
      `Ton pseudo Celsius Partner : ${config.CELSIUS_PARTNER_PSEUDO}`,
      `Ton email Celsius Partner : ${config.CELSIUS_PARTNER_EMAIL}`
    ].join('\n');
  }
  const l = [
    'Influenceur',
    `Telegram personnel : ${tg}`,
    `Email Celsius Partner / Pseudo Celsius Partner : ${c.emailCelsius || ''} / ${c.pseudoCelsius || ''}`,
    `Réseaux sociaux (liens) : ${liens}`,
    `Pays et langue de l'audience : ${c.pays || ''}`,
    '',
    "Conditions de l'influenceur",
    `CPA : ${c.cpa} €`,
    `RevShare : ${c.revshare} %`,
    '',
    'Ta part',
    `CPA : ${p.cpa === null ? '' : fmtN(p.cpa) + ' €'}`,
    `RevShare : ${fmtN(p.rs)} %`,
    `Ton pseudo Celsius Partner : ${config.CELSIUS_PARTNER_PSEUDO}`,
    `Ton email Celsius Partner : ${config.CELSIUS_PARTNER_EMAIL}`
  ];
  if (c.autres) l.push(`Autres conditions : ${c.autres}`);
  return l.join('\n');
}

// Fiche postée dans le groupe des contrats : qui l'envoie + le modèle JamBot déjà rempli (copiable d'un tap).
function carteZak(c, demo) {
  const p = partAgence(c);
  return [
    c.isSpecial ? '⭐ <b>DEMANDE SPÉCIALE</b>' : '📥 <b>NOUVEAU CONTRAT</b>',
    `De : <b>${esc(demo.name)}</b>${demo.tgUsername ? ' (@' + esc(demo.tgUsername) + ')' : ''} · part démarcheur ${esc(c.partDemarcheur)} €/FTD`,
    `Profil : <b>${esc(c.telegram)}</b>${c.typeProfil ? ' · ' + esc(c.typeProfil) : ''} · ${esc(c.cpa)} € + ${esc(c.revshare)} %`,
    p.depasse && !c.isSpecial ? '⚠️ <i>Au-delà de 80-40.</i>' : null,
    '',
    '👇 <i>Fiche JamBot prête : touche le bloc pour la copier, puis colle-la en réponse au modèle de JamBot dans Agence Zak.</i>',
    `<pre>${esc(texteJamBot(c))}</pre>`
  ].filter(l => l !== null).join('\n');
}
const ETAPES = [['recu', '📥 Reçu'], ['verifie', '🔎 Vérifié'], ['valide', '✅ Validé'], ['refuse', '❌ Refusé']];
const RANG = { envoye: 0, 'en validation': 1, verifie: 2, valide: 3, refuse: 3 };
const ST_VERS_STATUT = { recu: 'en validation', verifie: 'verifie', valide: 'valide', refuse: 'refuse' };
function clavierZak(id, statut) {
  const fait = (st) => statut === ST_VERS_STATUT[st] || (st !== 'refuse' && statut !== 'refuse' && RANG[statut] >= RANG[ST_VERS_STATUT[st]]);
  const bt = ([st, txt]) => ({ text: (fait(st) ? '✔ ' : '') + txt, callback_data: `st_${id}_${st}` });
  return { inline_keyboard: [ETAPES.slice(0, 3).map(bt), [bt(ETAPES[3])]] };
}
function contratRefuseMessage(pseudo) {
  return `❌ Contrat de <b>${esc(pseudo)}</b> refusé par Celsius. Contacte Zak si tu veux savoir pourquoi ou retenter avec d’autres conditions.`;
}

module.exports = {
  esc,
  partAgence,
  welcomeMessage,
  welcomeKeyboard,
  backKeyboard,
  remunerationMessage,
  inscriptionMessage,
  apresEnvoiMessage,
  aideMessage,
  contratMessageTemplate,
  demandeSpecialeTemplate,
  formatContractForAgence,
  contratRecuMessage,
  contratVerifieMessage,
  contratValideMessage,
  messagePourProfil,
  recapGroupe,
  carteZak,
  texteJamBot,
  clavierZak,
  contratRefuseMessage
};
