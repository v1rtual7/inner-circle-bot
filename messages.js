const config = require('./config');

function welcomeMessage(demarcheurName) {
  return `\u{1F31F} *ESPACE APPORTEUR*\n\nBienvenue ${demarcheurName} dans ton espace d\u00E9marcheur Inner Circle.\n\n*Le principe*\nTu trouves des influenceurs, tu n\u00E9gocies un contrat avec eux, et tu nous l\u2019envoies. On s\u2019occupe du reste : v\u00E9rification, cr\u00E9ation de compte, suivi. Toi, tu touches ta commission.\n\n*Les r\u00E8gles d\u2019or*\n\u2022 V\u00E9rifie toujours que le profil n\u2019est pas d\u00E9j\u00E0 inscrit avant d\u2019envoyer\n\u2022 Contrat total : 70 \u20AC CPA + 40 % RevShare maximum\n\u2022 Au-del\u00E0 de ce seuil \u2192 demande sp\u00E9ciale obligatoire\n\u2022 Qualit\u00E9 > quantit\u00E9 : 1 bon deal vaut mieux que 5 deals morts\n\n*Envoyer un contrat*\nUtilise le bouton ci-dessous ou copie le mod\u00E8le \u00AB Contrat par message \u00BB et envoie-le ici.`;
}

function welcomeKeyboard() {
  return {
    inline_keyboard: [
      [{ text: '\u{1F4E4} ENVOYER UN CONTRAT', url: config.SITE_URL + '#play-Acces' }],
      [{ text: '\u{1F4CB} Demande sp\u00E9ciale', url: config.SITE_URL + '#play-Acces' }],
      [{ text: '\u{1F4B0} Ta r\u00E9mun\u00E9ration', callback_data: 'remuneration' }],
      [{ text: '\u{1F4DD} Inscription Celsius', callback_data: 'inscription' }],
      [{ text: '\u{1F4E8} Apr\u00E8s l\u2019envoi', callback_data: 'apres_envoi' }],
      [{ text: '\u{1F4A1} Aide et astuces', callback_data: 'aide' }],
      [{ text: '\u{1F4C4} Contrat par message', callback_data: 'contrat_message' }],
      [{ text: '\u2B50 Demande par message', callback_data: 'demande_message' }]
    ]
  };
}

function remunerationMessage() {
  return '\u{1F4B0} *TA REMUNERATION*\n\n*Ton CPA : 10 EUR par FTD eligible.*\n\nPeu importe le deal negocie avec l influenceur, ta part est fixe :\n\n10 EUR par FTD\n\nAu-dela de 70-40 : demande speciale. Si elle est acceptee, ta part est de 5 EUR de CPA par FTD.\n\n*Quand :* entre le 5 et le 10 de chaque mois.\n*Comment :* en crypto.';
}

function inscriptionMessage() {
  return '\u{1F4DD} *INSCRIPTION CELSIUS*\n\nMessage a copier et envoyer a l influenceur pour qu il cree ses comptes :\n\n1. Celsius Casino -> celsius.casino\n2. Celsius Partner -> partner.celsius.casino\n\nUne fois les 2 comptes crees, envoie-moi : ton pseudo et email Celsius Partner.';
}

function apresEnvoiMessage() {
  return '\u{1F4E8} *APRES L ENVOI*\n\nUne fois ton contrat envoye :\n\n1. Verification\n2. Validation ou refus\n3. Contact\n4. Prevenir le profil\n\nTu seras notifie ici a chaque etape !';
}

function aideMessage() {
  return '\u{1F4A1} *AIDE ET ASTUCES*\n\nComposer le contrat : renseigne toutes les infos demandees.\n\nPresenter Celsius : plateforme crypto-gaming avec programme partenaire.\n\nErreurs a eviter :\n- Envoyer un profil deja inscrit\n- Promettre des revenus garantis\n- Negocier au-dessus du seuil sans demande speciale';
}

function contratMessageTemplate() {
  return '\u{1F4C4} *CONTRAT PAR MESSAGE*\n\nCopie et remplis ce modele :\n\nInfluenceur\nTelegram personnel : @\nEmail Celsius Partner / Pseudo Celsius Partner :\nReseaux sociaux (liens) :\nPays et langue de l audience :\n\nConditions\nCPA :\nRevShare :\n\nTa part\nCPA : 10 EUR';
}

function demandeSpecialeTemplate() {
  return '\u2B50 *DEMANDE SPECIALE*\n\nSi l influenceur demande plus de 70 EUR CPA + 40% RevShare, tu dois passer par une demande speciale.\n\nSi acceptee, ta part sera de 5 EUR de CPA par FTD.\n\nCopie et remplis le modele de demande speciale.';
}

function formatContractForAgence(data, demarcheurPseudo, demarcheurEmail) {
  return `Influenceur\nTelegram personnel : ${data.telegram || ''}\nEmail Celsius Partner / Pseudo Celsius Partner : ${data.emailCelsius || ''}\nReseaux sociaux (liens) : ${data.reseaux || ''}\nPays et langue de l audience : ${data.pays || ''}\n\nConditions de l influenceur\nCPA : ${data.cpa || ''}\nRevShare : ${data.revshare || ''}\n\nTa part\nCPA : ${data.isSpecial ? '5' : '10'} EUR\nTon pseudo Celsius Partner : ${config.CELSIUS_PARTNER_PSEUDO}\nTon email Celsius Partner : ${config.CELSIUS_PARTNER_EMAIL}`;
}

function contratRecuMessage(pseudo) {
  return `Contrat de ${pseudo} recu : il part en validation. Je te previens a chaque etape.`;
}

function contratVerifieMessage(pseudo) {
  return `Contrat de ${pseudo} verifie : envoye a Celsius pour la creation du compte.`;
}

function contratValideMessage(pseudo) {
  return `*CONTRAT VALIDE : ${pseudo}*\nCelsius a cree son compte et le contrat est enregistre.\n\nPreviens ton profil maintenant.`;
}

function messagePourProfil() {
  return 'Bonne nouvelle, ton contrat Celsius est valide. Un responsable va te contacter ici sur Telegram.';
}

module.exports = {
  welcomeMessage,
  welcomeKeyboard,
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
  messagePourProfil
};
