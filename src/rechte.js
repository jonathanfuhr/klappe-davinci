/**
 * Was das gekoppelte Konto im Plugin darf.
 *
 * Bis Klappe 1.12 hieß die Frage „Team oder Gast?", und das Plugin hat sie
 * nicht einmal gestellt: Es bot jedem alles an und ließ den Server absagen.
 * Mit den Agenturkonten (1.12) passt die Rolle nicht mehr zur Antwort – ein
 * Agenturkonto ist dem Namen nach ein Gast, darf aber in den Projekten seines
 * Kunden Videos anlegen, intern hochladen und die Endfassung setzen. Also
 * fragt das Plugin nach den **Rechten**, die `GET /v1/auth/me` seitdem nennt
 * (`capabilities`), und nicht nach der Rolle.
 *
 * Die Rechte sind ein Hinweis für die Oberfläche, keine Sicherung: Geprüft
 * wird je Projekt im Server. Sie entscheiden nur, was gar nicht erst
 * angeboten wird – ein Knopf, der nur scheitern kann, ist schlimmer als keiner.
 *
 * Rein rechnend, damit die Ableitung prüfbar bleibt.
 */

/** Die Rechte, die der Server nennt – in dieser Reihenfolge, ohne Zusätze. */
const RECHTE = [
  'createProjects',
  'createVideos',
  'uploadVersions',
  'setFinal',
  'readVersionSettings',
];

function alle(wert) {
  return Object.fromEntries(RECHTE.map((recht) => [recht, wert]));
}

/**
 * Die Rechte eines Servers, der noch keine `capabilities` schickt (vor 1.12).
 *
 * Für das Team ist das alles – genau so, wie das Plugin bisher gearbeitet hat.
 * Für einen Gast steht hier, was ein solcher Server einem Gast tatsächlich
 * erlaubt: Videos anlegen und hochladen entscheidet er je Projekt (externe
 * Projektadmins dürfen es), also bleibt beides angeboten. Projekte anlegen,
 * Endfassung und KI-Kennzeichnung setzen und die Fassungsvorgaben lesen weist
 * er jedem Gast ab – das Lesen der Vorgaben hat das Plugin schon immer still
 * übergangen, und die anderen drei Knöpfe konnten nur scheitern.
 */
function ausRolle(role) {
  if (role !== 'GUEST') return alle(true);
  return {
    createProjects: false,
    createVideos: true,
    uploadVersions: true,
    setFinal: false,
    readVersionSettings: false,
  };
}

/**
 * Die Rechte aus der Antwort von `GET /v1/auth/me`.
 *
 * Ohne Konto gibt es keine Rechte. Schickt der Server `capabilities`, gelten
 * sie; fehlt darin ein einzelnes Feld (oder ist es kein Wahrheitswert), füllt
 * es die Ableitung aus der Rolle – ein halber Satz Rechte soll das Plugin
 * nicht stiller machen, als es gegen einen alten Server wäre.
 */
function aus(konto) {
  if (!konto || typeof konto !== 'object') return alle(false);

  const ausDerRolle = ausRolle(konto.role);
  const vomServer = konto.capabilities;
  if (!vomServer || typeof vomServer !== 'object') return ausDerRolle;

  return Object.fromEntries(
    RECHTE.map((recht) => [
      recht,
      typeof vomServer[recht] === 'boolean' ? vomServer[recht] : ausDerRolle[recht],
    ]),
  );
}

/**
 * Die Kunden, für die das Konto als Agentur arbeitet. Leer bei allen anderen
 * Konten – und bei einem Server, der `agency` noch nicht kennt.
 */
function agenturKunden(konto) {
  const eintraege = Array.isArray(konto?.agency) ? konto.agency : [];
  return eintraege
    .map((eintrag) => String(eintrag?.customerName || eintrag?.customerKey || '').trim())
    .filter(Boolean);
}

/**
 * Was für ein Konto das ist – für die Anzeige im Kopf, nicht für
 * Entscheidungen (die treffen die Rechte).
 *
 * `agentur` geht vor der Rolle: Ein Agenturkonto trägt die Rolle `GUEST`, ist
 * aber kein Gast im Sinne von „schaut sich eine Freigabe an".
 */
function kontoArt(konto) {
  if (!konto) return '';
  if (Array.isArray(konto.agency) && konto.agency.length > 0) return 'agentur';
  return konto.role === 'GUEST' ? 'gast' : 'team';
}

module.exports = { RECHTE, ausRolle, aus, agenturKunden, kontoArt };
