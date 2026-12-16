/**
 * Das Panel.
 *
 * Reine Anzeige: Alles, was Node braucht, läuft im Hauptprozess und ist über
 * `window.klappe` erreichbar. Hier steht nur, was jemand sieht und anklickt.
 */

const el = (id) => document.getElementById(id);

/* -------------------------------------------------------------- Sprache */

/**
 * Mehrsprachigkeit im Panel.
 *
 * Wie im Hauptprozess ist **der deutsche Satz der Schlüssel** – im Code steht
 * ein lesbarer Satz, kein Kürzel. Den Katalog schickt der Hauptprozess mit dem
 * Zustand herüber; der Renderer kann nicht `require`n.
 */
let katalog = {};

function t(deutsch, werte) {
  const text = katalog[deutsch] || deutsch;
  if (!werte) return text;
  return text.replace(/\{(\w+)\}/g, (treffer, name) =>
    Object.prototype.hasOwnProperty.call(werte, name) ? String(werte[name]) : treffer,
  );
}

/**
 * Das feste HTML übersetzen.
 *
 * Weil der deutsche Satz der Schlüssel ist, braucht keine einzige Stelle im
 * HTML ein `data-i18n`: Was im Katalog steht, wird ersetzt, alles andere
 * bleibt. Ein `<option>`-Text, ein `placeholder` und ein `title` gehören
 * genauso dazu wie der sichtbare Text – sonst bliebe die Hälfte deutsch.
 *
 * Übersetzt wird gegen das **Original**, das beim ersten Lauf gemerkt wird:
 * Sonst wäre nach einem Sprachwechsel der englische Text der Schlüssel, und
 * der steht im Katalog nicht.
 */
const originale = new WeakMap();

function merkeUndUebersetze(knoten, feld, wert) {
  if (!originale.has(knoten)) originale.set(knoten, {});
  const merker = originale.get(knoten);
  if (merker[feld] === undefined) merker[feld] = wert;
  const uebersetzt = t(merker[feld]);
  if (uebersetzt !== wert) return uebersetzt;
  return null;
}

function uebersetzeDokument() {
  const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const texte = [];
  while (lauf.nextNode()) texte.push(lauf.currentNode);

  for (const knoten of texte) {
    const roh = knoten.nodeValue;
    if (!roh || !roh.trim()) continue;
    // Der Abstand um den Text herum bleibt, wie er ist – er kommt aus der
    // Einrückung im HTML und hat mit Sprache nichts zu tun.
    const [, vorne, kern, hinten] = roh.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const neu = merkeUndUebersetze(knoten, 'text', kern);
    if (neu !== null) knoten.nodeValue = `${vorne}${neu}${hinten}`;
  }

  for (const element of document.querySelectorAll('[placeholder]')) {
    const neu = merkeUndUebersetze(element, 'placeholder', element.placeholder);
    if (neu !== null) element.placeholder = neu;
  }

  for (const element of document.querySelectorAll('[title]')) {
    const neu = merkeUndUebersetze(element, 'title', element.title);
    if (neu !== null) element.title = neu;
  }
}

/** Resolves Markerfarben, in Resolves Reihenfolge. */
const MARKER_FARBEN = [
  'Blue',
  'Cyan',
  'Green',
  'Yellow',
  'Red',
  'Pink',
  'Purple',
  'Fuchsia',
  'Rose',
  'Lavender',
  'Sky',
  'Mint',
  'Lemon',
  'Sand',
  'Cocoa',
  'Cream',
];

const zustand = {
  settings: null,
  context: null,
  mapping: null,
  user: null,
  /**
   * Was das Konto darf (`createProjects`, `createVideos`, `uploadVersions`,
   * `setFinal`, `readVersionSettings`) – abgeleitet im Hauptprozess. `null`
   * heißt „nicht bekannt"; siehe `darf()`.
   */
  rechte: null,
  /** `team`, `agentur` oder `gast` – nur für die Anzeige im Kopf. */
  kontoArt: '',
  agenturKunden: [],
  hasToken: false,
  kommentare: [],
  zahlen: { open: 0, resolved: 0, total: 0 },
  fassungseinstellungen: { internalEnabled: false, internalByDefault: false },
  /** Katalog der KI-Arten und der globale Schalter des Workspace. */
  kiArten: { enabled: false, kinds: [] },
  /** Die Videos des gewählten Projekts – sie tragen die KI-Kennzeichnung mit. */
  videos: [],
  /** Was am gewählten Video steht; daran misst sich, ob etwas zu schreiben ist. */
  kiStand: null,
  /** Ist die Overlay-Spur gerade sichtbar? Nach dem Einfügen ja. */
  overlaysSichtbar: true,
  /** Welche Sprache gilt, und woher sie kommt. */
  sprache: null,
  dokumentUebersetzt: false,
  /** Presets aus Resolve, schon in Standard und Eigene geteilt. */
  presets: { alle: [], standard: [], eigene: [], sichtbare: [] },
  laueftUpload: false,
  /** Läuft ein Stapel? Dann darf weder ein Einzel-Upload noch ein Neuladen dazwischen. */
  laueftStapel: false,
};

/* ---------------------------------------------------------------- Helfer */

/**
 * Darf das Konto das? Die Rechte sind ein Hinweis für die Oberfläche – geprüft
 * wird im Server, je Projekt. Sind sie nicht bekannt (Verbindung gestört),
 * bleibt alles angeboten wie bisher: Ein Schluckauf beim Abfragen soll keine
 * Knöpfe verschwinden lassen, und scheitern würde der Aufruf dann ohnehin mit
 * einer ehrlicheren Meldung.
 */
function darf(recht) {
  return zustand.rechte ? Boolean(zustand.rechte[recht]) : true;
}

function status(text, art = '') {
  const zeile = el('statuszeile');
  zeile.textContent = text || '';
  zeile.className = `status ${art}`;
}

/**
 * Ruft den Hauptprozess und packt die Antwort aus. Fehler landen in der
 * Statuszeile – und wenn der Token nicht mehr gilt, gleich mit dem Hinweis,
 * was jetzt zu tun ist.
 */
async function aufruf(versprechen, { still = false } = {}) {
  try {
    const antwort = await versprechen;
    if (antwort && antwort.ok) return antwort.data;

    const meldung = antwort?.error || t('Unbekannter Fehler.');
    if (!still) status(meldung, 'fehler');
    if (antwort?.status === 401) {
      zustand.hasToken = false;
      zeichneKopf();
    }
    return null;
  } catch (fehler) {
    if (!still) status(fehler.message, 'fehler');
    return null;
  }
}

function textKnoten(tag, klasse, text) {
  const knoten = document.createElement(tag);
  if (klasse) knoten.className = klasse;
  if (text !== undefined) knoten.textContent = text;
  return knoten;
}

function option(wert, beschriftung, daten = {}) {
  const knoten = document.createElement('option');
  knoten.value = wert;
  knoten.textContent = beschriftung;
  for (const [name, inhalt] of Object.entries(daten)) knoten.dataset[name] = inhalt;
  return knoten;
}

function zeitpunkt(iso) {
  if (!iso) return '';
  const datum = new Date(iso);
  if (Number.isNaN(datum.getTime())) return '';
  // Datum und Uhrzeit in der Sprache, die gerade gilt – ein deutsches Datum
  // in einer englischen Oberfläche liest sich falsch.
  return datum.toLocaleString(zustand.sprache?.locale || 'de', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* -------------------------------------------- Auswahllisten (Projekt/Video) */

/**
 * Projekt-, Video- und Fassungslisten füllen. Zwei Stellen im Panel brauchen
 * dieselben Listen – der Upload-Dialog und das Zuordnen –, deshalb stehen sie
 * hier einmal und nicht zweimal.
 */
async function fuelleProjekte(feld, vorauswahl, { mitNeu = false } = {}) {
  // Die Vorauswahl mitgeben: Ein inzwischen archiviertes Projekt, auf das die
  // Timeline schon zeigt, soll stehen bleiben – sonst fiele die Auswahl
  // stillschweigend auf ein anderes, und niemand sähe, warum.
  const projekte = await aufruf(window.klappe.projects({ ausser: vorauswahl || '' }));
  if (!projekte) return null;

  feld.textContent = '';
  // Nur im Upload-Dialog: Beim Zuordnen einer vorhandenen Fassung wäre ein
  // frisches, leeres Projekt sinnlos.
  // Und nur, wer Projekte anlegen darf – einer Agentur legt das Team sie an.
  if (mitNeu && darf('createProjects')) {
    feld.appendChild(option('__neu__', `➕ ${t('Neues Projekt anlegen')}`));
  }
  for (const projekt of projekte) {
    feld.appendChild(
      // Beschriftung nach der Vorlage aus den Einstellungen
      // (`2601_Kunde_Kampagne`) – gebaut im Hauptprozess, wo die Einstellungen
      // liegen. Der **Name** bleibt daneben: Er geht in den Dateinamen ein,
      // und der folgt Klappes Schema, nicht dieser Anzeigevorlage.
      option(projekt.id, projekt.listenname || projekt.name, {
        name: projekt.name,
        // Der Kunde steht im Dateinamen – hier hängt er schon an der Auswahl,
        // statt später noch einmal erfragt zu werden.
        kunde: projekt.customer || '',
      }),
    );
  }
  if (vorauswahl && [...feld.options].some((eintrag) => eintrag.value === vorauswahl)) {
    feld.value = vorauswahl;
  }
  return projekte;
}

async function fuelleVideos(feld, projectId, { mitNeu = false, vorauswahl = '' } = {}) {
  const videos = projectId ? await aufruf(window.klappe.videos(projectId), { still: true }) : [];

  feld.textContent = '';
  if (mitNeu && darf('createVideos')) {
    feld.appendChild(option('__neu__', `➕ ${t('Neues Video anlegen')}`));
  }
  for (const video of videos || []) {
    feld.appendChild(option(video.id, video.name, { name: video.name }));
  }
  if (vorauswahl && [...feld.options].some((eintrag) => eintrag.value === vorauswahl)) {
    feld.value = vorauswahl;
  }
  return videos || [];
}

async function fuelleFassungen(feld, videoId, { neuText = '', vorauswahl = '' } = {}) {
  const gueltig = videoId && videoId !== '__neu__';
  const fassungen = gueltig
    ? await aufruf(window.klappe.versions(videoId), { still: true })
    : [];

  feld.textContent = '';
  if (neuText) feld.appendChild(option('neu', neuText));
  for (const fassung of fassungen || []) {
    feld.appendChild(
      option(
        String(fassung.versionNumber),
        `${t('Fassung {nummer}', { nummer: fassung.versionNumber })}${
          fassung.label ? ` – ${fassung.label}` : ''
        }${fassung.internal ? ` (${t('intern')})` : ''}`,
        { id: fassung.id },
      ),
    );
  }
  if (vorauswahl && [...feld.options].some((eintrag) => eintrag.value === vorauswahl)) {
    feld.value = vorauswahl;
  }
  return fassungen || [];
}

/* -------------------------------------------------------------- Zeichnen */

function zeichneKopf() {
  const ampel = el('verbindung');
  const konto = el('konto');
  konto.title = '';

  if (!zustand.settings?.serverUrl) {
    ampel.className = 'ampel';
    konto.textContent = t('keine Adresse eingetragen');
    return;
  }
  if (!zustand.hasToken) {
    ampel.className = 'ampel';
    konto.textContent = t('nicht verbunden');
    return;
  }
  if (!zustand.user) {
    ampel.className = 'ampel gestoert';
    konto.textContent = t('Verbindung gestört');
    return;
  }

  ampel.className = 'ampel verbunden';
  // Die Art kommt aus dem Hauptprozess; ein Agenturkonto trägt die Rolle
  // `GUEST` und wäre nach der Rolle allein falsch beschriftet.
  const art = zustand.kontoArt || (zustand.user.role === 'GUEST' ? 'gast' : 'team');
  const beschriftung = { team: t('Team'), agentur: t('Agentur'), gast: t('Gast') }[art];
  konto.textContent = `${zustand.user.name} · ${beschriftung}`;
  // Für wen die Agentur arbeitet, passt nicht mehr in die Zeile – aber in den
  // Hinweis darüber.
  const kunden = zustand.agenturKunden || [];
  if (art === 'agentur' && kunden.length > 0) {
    konto.title = t('Agentur für {kunden}', { kunden: kunden.join(', ') });
  }
}

function zeichneKontext() {
  const ziel = el('kontext-text');
  ziel.textContent = '';
  const context = zustand.context;

  if (!context || !context.ok) {
    ziel.textContent = context?.reason || t('Resolve ist nicht erreichbar.');
    return;
  }

  const teile = [];
  if (Number.isFinite(context.markIn) && Number.isFinite(context.markOut)) {
    teile.push(t('In/Out gesetzt ({von}–{bis})', { von: context.markIn, bis: context.markOut }));
  } else if (context.markInOutQuelle === 'keine-methode') {
    // Nicht dasselbe wie „kein In/Out gesetzt": Diese Resolve-Fassung kennt
    // `GetMarkInOut()` nicht, und dann ist ein Bereichsexport aus dem Panel
    // heraus grundsätzlich nicht möglich. Das gehört gesagt.
    teile.push(t('ganze Timeline (Resolve nennt kein In/Out)'));
  } else {
    teile.push(t('ganze Timeline'));
  }
  if (context.frameRate) teile.push(t('{rate} fps', { rate: context.frameRate }));

  ziel.appendChild(textKnoten('strong', '', `${context.projectName} · ${context.timelineName}`));
  ziel.appendChild(document.createTextNode(` — ${teile.join(' · ')}`));
}

function zeichneZuordnung() {
  const karte = el('zuordnung');
  karte.textContent = '';

  if (!zustand.context?.ok) {
    karte.appendChild(textKnoten('p', 'klein', t('Ohne offene Timeline gibt es nichts zuzuordnen.')));
    return;
  }

  const knoepfe = textKnoten('div', 'werkzeuge');

  if (!zustand.mapping?.versionId) {
    karte.appendChild(
      textKnoten(
        'p',
        'klein',
        t(
          'Diese Timeline ist noch keiner Fassung zugeordnet. Nach dem Hochladen aus dem Panel steht sie hier von selbst – wer von Hand exportiert und im Browser hochgeladen hat, verknüpft sie hier.',
        ),
      ),
    );
    const zuordnen = textKnoten('button', 'wichtig', t('Fassung zuordnen …'));
    zuordnen.addEventListener('click', () => oeffneZuordnen());
    knoepfe.appendChild(zuordnen);
    karte.appendChild(knoepfe);
    return;
  }

  const eintrag = zustand.mapping;
  const zeile = textKnoten('div', '');
  zeile.appendChild(textKnoten('strong', '', eintrag.videoName || t('Video')));
  zeile.appendChild(
    document.createTextNode(
      ` · ${t('Fassung {nummer}', { nummer: eintrag.versionNumber ?? '?' })}${
        eintrag.wholeTimeline
          ? ''
          : ` · ${t('Render-Anfang Frame {frame}', { frame: eintrag.renderIn })}`
      }`,
    ),
  );
  karte.appendChild(zeile);
  karte.appendChild(
    textKnoten(
      'p',
      'klein',
      t('zuletzt am {zeitpunkt}', { zeitpunkt: zeitpunkt(eintrag.updatedAt) || t('unbekannt') }),
    ),
  );

  const aendern = textKnoten('button', '', t('Ändern …'));
  aendern.addEventListener('click', () => oeffneZuordnen());

  const loesen = textKnoten('button', 'leise', t('Zuordnung lösen'));
  loesen.addEventListener('click', async () => {
    if (!window.confirm(t('Die Zuordnung dieser Timeline entfernen?'))) return;
    const weg = await aufruf(window.klappe.mappingRemove(zustand.context.timelineId));
    if (weg !== null) {
      status(t('Zuordnung gelöst.'), 'gut');
      await ladeZustand();
    }
  });

  knoepfe.appendChild(aendern);
  knoepfe.appendChild(loesen);
  karte.appendChild(knoepfe);
}

function passtZumFilter(kommentar) {
  const filter = document.querySelector('input[name="filter"]:checked').value;
  if (filter === 'alle') return true;
  return !kommentar.resolvedAt;
}

function zeichneKommentare() {
  const liste = el('kommentarliste');
  liste.textContent = '';

  const sichtbar = zustand.kommentare.filter(passtZumFilter);
  el('kommentar-zahl').textContent = t('{offen} offen · {gesamt} gesamt', {
    offen: zustand.zahlen.open,
    gesamt: zustand.zahlen.total,
  });

  if (sichtbar.length === 0) {
    liste.appendChild(
      textKnoten(
        'li',
        'klein',
        zustand.mapping?.versionId
          ? t('Keine Kommentare in dieser Auswahl.')
          : t('Erst eine Fassung zuordnen, dann stehen die Kommentare hier.'),
      ),
    );
    return;
  }

  for (const kommentar of sichtbar) liste.appendChild(zeichneEinenKommentar(kommentar));
}

function zeichneEinenKommentar(kommentar) {
  const eintrag = textKnoten('li', `kommentar${kommentar.resolvedAt ? ' erledigt' : ''}`);

  const kopf = textKnoten('div', 'kommentar-kopf');
  kopf.appendChild(textKnoten('span', 'autor', kommentar.author?.name || t('Unbekannt')));

  if (Number.isFinite(kommentar.frame)) {
    const sprung = textKnoten(
      'button',
      'tc',
      kommentar.timecode || t('Frame {frame}', { frame: kommentar.frame }),
    );
    sprung.title = t('Playhead auf diese Stelle setzen');
    sprung.addEventListener('click', async () => {
      const ergebnis = await aufruf(window.klappe.seek(kommentar.frame));
      if (ergebnis) status(t('Playhead auf {timecode}', { timecode: ergebnis.timecode }), 'gut');
    });
    kopf.appendChild(sprung);
  } else {
    kopf.appendChild(textKnoten('span', 'klein', t('allgemein')));
  }

  kopf.appendChild(textKnoten('span', 'zeit', zeitpunkt(kommentar.createdAt)));
  eintrag.appendChild(kopf);

  eintrag.appendChild(textKnoten('div', 'rumpf', kommentar.body || ''));

  if (kommentar.annotation?.strokes?.length) {
    eintrag.appendChild(textKnoten('div', 'zeichnung', t('✎ mit Zeichnung')));
  }

  if (kommentar.replies?.length) {
    const antworten = textKnoten('div', 'antworten');
    for (const antwort of kommentar.replies) {
      const zeile = textKnoten('div', 'antwort');
      zeile.appendChild(textKnoten('span', 'autor', `${antwort.author?.name || t('Unbekannt')}: `));
      zeile.appendChild(document.createTextNode(antwort.body || ''));
      antworten.appendChild(zeile);
    }
    eintrag.appendChild(antworten);
  }

  eintrag.appendChild(zeichneAntwortfeld(kommentar));
  return eintrag;
}

function zeichneAntwortfeld(kommentar) {
  const feld = textKnoten('div', 'antwortfeld');
  const eingabe = document.createElement('textarea');
  eingabe.placeholder = t('Antworten …');
  feld.appendChild(eingabe);

  const knoepfe = textKnoten('div', 'werkzeuge');
  const senden = textKnoten('button', '', t('Antworten'));
  senden.addEventListener('click', async () => {
    const text = eingabe.value.trim();
    if (!text) return;
    senden.disabled = true;
    const antwort = await aufruf(window.klappe.reply(zustand.mapping.versionId, kommentar.id, text));
    senden.disabled = false;
    if (antwort) {
      eingabe.value = '';
      status(t('Antwort ist in Klappe.'), 'gut');
      await ladeKommentare();
    }
  });

  const erledigt = textKnoten(
    'button',
    'leise',
    kommentar.resolvedAt ? t('Wieder öffnen') : t('Erledigt'),
  );
  erledigt.addEventListener('click', async () => {
    erledigt.disabled = true;
    const ergebnis = await aufruf(window.klappe.setResolved(kommentar.id, !kommentar.resolvedAt));
    erledigt.disabled = false;
    if (ergebnis !== null) await ladeKommentare();
  });

  knoepfe.appendChild(senden);
  knoepfe.appendChild(erledigt);
  feld.appendChild(knoepfe);
  return feld;
}

/* ------------------------------------------------------------- Zuordnen */

/**
 * Zuordnen ist ein eigener Vorgang, kein halber Upload.
 *
 * Der übliche Fall: Jemand hat aus Resolve exportiert und die Datei im Browser
 * hochgeladen. Dann gibt es die Fassung längst, und der Timeline fehlt nur die
 * Verknüpfung – ohne die weiß das Panel nicht, wessen Kommentare es holen soll.
 */
async function oeffneZuordnen() {
  if (!zustand.hasToken) {
    status(t('Erst verbinden (Einstellungen).'), 'fehler');
    return;
  }
  if (!zustand.context?.ok) {
    status(zustand.context?.reason || t('Resolve ist nicht erreichbar.'), 'fehler');
    return;
  }

  el('zuordnen-form').classList.remove('versteckt');
  status(t('Ziel wählen und übernehmen.'));

  const vorher = zustand.mapping || {};
  await fuelleProjekte(el('zu-projekt'), vorher.projectId);
  await fuelleVideos(el('zu-video'), el('zu-projekt').value, { vorauswahl: vorher.videoId });
  await fuelleFassungen(el('zu-fassung'), el('zu-video').value, {
    vorauswahl: vorher.versionNumber !== undefined ? String(vorher.versionNumber) : '',
  });

  el('zu-renderin').value = String(vorher.wholeTimeline === false ? vorher.renderIn || 0 : 0);
}

function schliesseZuordnen() {
  el('zuordnen-form').classList.add('versteckt');
}

async function uebernehmeZuordnung() {
  const context = zustand.context;
  if (!context?.ok) return;

  const fassung = el('zu-fassung').selectedOptions[0];
  if (!fassung || !fassung.dataset.id) {
    status(t('Zu diesem Video gibt es noch keine Fassung, die sich zuordnen ließe.'), 'fehler');
    return;
  }

  const renderIn = Math.max(0, Math.round(Number(el('zu-renderin').value) || 0));

  const eintrag = await aufruf(
    window.klappe.mappingPut(context.timelineId, {
      timelineName: context.timelineName,
      resolveProject: context.projectName,
      projectId: el('zu-projekt').value,
      projectName: el('zu-projekt').selectedOptions[0]?.dataset.name || '',
      videoId: el('zu-video').value,
      videoName: el('zu-video').selectedOptions[0]?.dataset.name || '',
      versionId: fassung.dataset.id,
      versionNumber: Number(fassung.value),
      wholeTimeline: renderIn === 0,
      renderIn,
      renderOut: null,
      timelineStart: context.startFrame,
      frameRate: context.frameRate,
      dropFrame: context.dropFrame,
    }),
  );

  if (!eintrag) return;
  schliesseZuordnen();
  status(
    t('Zugeordnet: {video}, Fassung {nummer}{bereich}.', {
      video: eintrag.videoName || t('Video'),
      nummer: eintrag.versionNumber,
      bereich: renderIn > 0 ? ` (${t('Render-Anfang Frame {frame}', { frame: renderIn })})` : '',
    }),
    'gut',
  );
  await ladeZustand();
}

/** Den Render-Anfang aus dem gesetzten In/Out übernehmen. */
function renderAnfangAusInOut() {
  const context = zustand.context;
  if (!context?.ok || !Number.isFinite(context.markIn)) {
    status(t('In der Timeline ist kein In/Out gesetzt.'), 'fehler');
    return;
  }
  el('zu-renderin').value = String(context.markIn);
  status(t('Render-Anfang auf Frame {frame} gesetzt.', { frame: context.markIn }));
}

/* ---------------------------------------------------------------- Stapel */

/**
 * Stapel-Export: mehrere Timelines hintereinander.
 *
 * Die Aufteilung folgt der Wirklichkeit im Haus: **Ein Projekt für den ganzen
 * Stapel**, je Timeline ein Video. Eine Projektauswahl in jeder Zeile wäre
 * nicht nur unübersichtlich, sie wäre auch eine Anfrage je Zeile, nur um die
 * Videoliste zu füllen. Wer in zwei Projekte ausspielen will, macht zwei
 * Stapel – das kommt seltener vor als der Fall, für den das hier gebaut ist.
 */
let stapelZeilen = [];
/** Die Videos des gewählten Klappe-Projekts – einmal geholt, von allen Zeilen benutzt. */
let stapelVideoListe = [];
/** Schon einmal eingelesen? Dann bleibt die Auswahl beim Reiterwechsel stehen. */
let stapelGeladen = false;

async function ladeStapel() {
  if (!zustand.hasToken) {
    status(t('Erst verbinden (Einstellungen).'), 'fehler');
    return;
  }

  const liste = (await ladePresets()).sichtbare;
  if (liste.length > 0) {
    const feld = el('stapel-preset');
    const vorher = feld.value || zustand.settings?.defaultPreset || '';
    feld.textContent = '';
    for (const name of liste) feld.appendChild(option(name, name));
    if (vorher && [...feld.options].some((eintrag) => eintrag.value === vorher)) {
      feld.value = vorher;
    }
  }

  if (!el('stapel-ablage').dataset.beruehrt) {
    const vorgabe = zustand.settings?.archiveDir || '';
    el('stapel-ablage').value = vorgabe;
    el('stapel-ablage-an').checked = Boolean(vorgabe);
    zeigeStapelAblage();
  }

  if (el('stapel-ziel-projekt').options.length === 0) {
    await fuelleProjekte(el('stapel-ziel-projekt'), zustand.mapping?.projectId);
  }

  // Nur beim ersten Öffnen von selbst einlesen: Wer zehn Haken gesetzt hat und
  // kurz in die Einstellungen schaut, soll sie wiederfinden. Zum Auffrischen
  // steht „Timelines einlesen" da.
  if (!stapelGeladen) await ladeStapelTimelines();
}

function zeigeStapelAblage() {
  el('stapel-ablage-zeile').classList.toggle('versteckt', !el('stapel-ablage-an').checked);
}

/** Die Timelines aus Resolve holen und als Liste zeichnen. */
async function ladeStapelTimelines() {
  const daten = await aufruf(window.klappe.stapelTimelines());
  if (!daten) return;
  if (!daten.ok) {
    el('stapel-projekt').textContent = daten.reason || '';
    stapelZeilen = [];
    el('stapel-liste').textContent = '';
    return;
  }

  stapelZeilen = daten.timelines || [];
  stapelGeladen = true;
  el('stapel-projekt').textContent = t('{anzahl} Timelines im Resolve-Projekt „{projekt}".', {
    anzahl: stapelZeilen.length,
    projekt: daten.projectName,
  });

  // Die aktive Timeline ist vorangehakt: Wer den Reiter öffnet, hat meistens
  // genau die im Blick und nimmt die anderen dazu.
  for (const timeline of stapelZeilen) {
    timeline.gewaehlt = timeline.id === daten.aktuellId;
  }

  await zeichneStapelListe();
}

/** Die Videos des gewählten Klappe-Projekts – einmal für alle Zeilen. */
async function stapelVideos() {
  const projectId = el('stapel-ziel-projekt').value;
  if (!projectId || projectId === '__neu__') return [];
  return (await aufruf(window.klappe.videos(projectId), { still: true })) || [];
}

async function zeichneStapelListe() {
  const liste = el('stapel-liste');
  liste.textContent = '';
  const videos = await stapelVideos();
  stapelVideoListe = videos;

  for (const timeline of stapelZeilen) {
    const zeile = textKnoten('li', 'stapelzeile');

    /* Erste Zeile: was ausgespielt wird ------------------------------- */
    const kopf = textKnoten('div', 'stapelkopf');

    const haken = document.createElement('input');
    haken.type = 'checkbox';
    haken.checked = Boolean(timeline.gewaehlt);
    haken.addEventListener('change', () => {
      timeline.gewaehlt = haken.checked;
    });

    const beschriftung = textKnoten('label', 'stapelname');
    beschriftung.appendChild(haken);
    beschriftung.appendChild(textKnoten('span', '', timeline.name));

    // Was ausgespielt würde, steht hier – das ist der Grund, die Timelines
    // überhaupt aufzulisten, statt blind alle zu nehmen.
    const bereich =
      Number.isFinite(timeline.markIn) && Number.isFinite(timeline.markOut)
        ? t('In/Out {von}–{bis} ({anzahl} Frames)', {
            von: timeline.markIn,
            bis: timeline.markOut,
            anzahl: timeline.markOut - timeline.markIn,
          })
        : t('ganze Timeline ({anzahl} Frames)', { anzahl: timeline.frameCount });

    kopf.appendChild(beschriftung);
    kopf.appendChild(textKnoten('span', 'klein', bereich));

    /* Zweite Zeile: wohin ---------------------------------------------- */
    // Zwei Zeilen, weil es sonst zu eng wird: Auswahl, Name und Nummer
    // nebeneinander passen in einem Panel von 400 Pixeln nicht mehr.
    const ziel = textKnoten('div', 'stapelziel');

    const auswahl = document.createElement('select');
    if (darf('createVideos')) auswahl.appendChild(option('__neu__', `➕ ${t('neues Video')}`));
    for (const video of videos) auswahl.appendChild(option(video.id, video.name));
    // Ist die Timeline schon zugeordnet, zeigt sie von selbst auf ihr Video.
    if (timeline.videoId && [...auswahl.options].some((e) => e.value === timeline.videoId)) {
      auswahl.value = timeline.videoId;
    }

    // Der Name des neuen Videos: Der Timeline-Name ist nur der **Vorschlag**.
    // Timelines heißen „Teaser_v4b_FINAL2"; das Video in Klappe soll „Teaser"
    // heißen dürfen, ohne dass dafür die Timeline umbenannt werden muss.
    const nameFeld = document.createElement('input');
    nameFeld.type = 'text';
    nameFeld.className = 'stapelneu';
    nameFeld.placeholder = t('Name des neuen Videos');
    nameFeld.value = timeline.neuerName ?? timeline.name;
    nameFeld.addEventListener('input', () => {
      timeline.neuerName = nameFeld.value;
    });

    const nummerFeld = document.createElement('input');
    nummerFeld.type = 'number';
    nummerFeld.className = 'stapelnummer';
    nummerFeld.min = '1';
    nummerFeld.step = '0.5';
    nummerFeld.placeholder = t('Nr.');
    nummerFeld.title = t('Fassungsnummer – leer heißt: Klappe zählt weiter');
    if (Number.isFinite(timeline.nummer)) nummerFeld.value = String(timeline.nummer);
    nummerFeld.addEventListener('input', () => {
      const wert = Number(nummerFeld.value);
      timeline.nummer = nummerFeld.value.trim() && wert > 0 ? wert : null;
    });

    const zeigeNamensfeld = () => {
      nameFeld.classList.toggle('versteckt', auswahl.value !== '__neu__');
    };
    auswahl.addEventListener('change', () => {
      timeline.zielVideo = auswahl.value;
      zeigeNamensfeld();
    });
    timeline.zielVideo = auswahl.value;
    zeigeNamensfeld();

    ziel.appendChild(auswahl);
    ziel.appendChild(nameFeld);
    ziel.appendChild(nummerFeld);

    zeile.appendChild(kopf);
    zeile.appendChild(ziel);
    liste.appendChild(zeile);
  }
}

function alleStapel(gewaehlt) {
  for (const timeline of stapelZeilen) timeline.gewaehlt = gewaehlt;
  for (const haken of el('stapel-liste').querySelectorAll('input[type="checkbox"]')) {
    haken.checked = gewaehlt;
  }
}

/**
 * Den Stapel starten.
 *
 * Neue Videos werden **vorher** angelegt, nicht im Lauf: Wenn der Server dabei
 * zickt, soll das auffallen, bevor eine halbe Stunde gerendert wurde.
 */
async function starteStapel() {
  if (zustand.laueftStapel || zustand.laueftUpload) return;

  const gewaehlte = stapelZeilen.filter((timeline) => timeline.gewaehlt);
  if (gewaehlte.length === 0) {
    status(t('Für den Stapel ist keine Timeline ausgewählt.'), 'fehler');
    return;
  }

  const preset = el('stapel-preset').value;
  if (!preset) {
    status(t('Es ist kein Render-Preset gewählt.'), 'fehler');
    return;
  }

  const laedtHoch = el('stapel-upload-an').checked;
  const archiveDir = el('stapel-ablage-an').checked ? el('stapel-ablage').value.trim() : '';
  if (!laedtHoch && !archiveDir) {
    status(t('Ohne Upload und ohne lokale Ablage bliebe vom Rendern nichts übrig.'), 'fehler');
    return;
  }
  if (el('stapel-ablage-an').checked && !archiveDir) {
    status(t('Für die lokale Ablage fehlt der Ordner.'), 'fehler');
    return;
  }

  const projectId = el('stapel-ziel-projekt').value;
  const projectName = el('stapel-ziel-projekt').selectedOptions[0]?.dataset.name || '';
  const kunde = el('stapel-ziel-projekt').selectedOptions[0]?.dataset.kunde || '';
  if (!projectId || projectId === '__neu__') {
    status(t('Für den Stapel fehlt das Projekt in Klappe.'), 'fehler');
    return;
  }

  const sicher = window.confirm(
    `${t('{anzahl} Timelines ausspielen?', { anzahl: gewaehlte.length })}\n\n${t(
      'Das läuft eine nach der anderen und kann lange dauern. Abbrechen hält nach der laufenden Timeline an.',
    )}`,
  );
  if (!sicher) return;

  zustand.laueftStapel = true;
  el('stapel-start').disabled = true;
  el('stapel-ergebnis').classList.add('versteckt');

  // Erst die Videos, dann der Stapel – siehe oben.
  const auftraege = [];
  for (const timeline of gewaehlte) {
    let videoId = timeline.zielVideo;
    let videoName = '';

    // Ohne „neues Video" kann die Auswahl leer sein – ein Projekt ohne Videos,
    // in dem das Konto keine anlegen darf. Nur lokal ablegen geht trotzdem;
    // dann heißt die Datei nach der Timeline.
    if (!videoId && laedtHoch) {
      status(t('Für „{timeline}" ist kein Video gewählt.', { timeline: timeline.name }), 'fehler');
      zustand.laueftStapel = false;
      el('stapel-start').disabled = false;
      return;
    }

    if (videoId === '__neu__') {
      const wunschname = (timeline.neuerName ?? timeline.name).trim();
      if (!wunschname) {
        status(
          t('Für „{timeline}" fehlt der Name des neuen Videos.', { timeline: timeline.name }),
          'fehler',
        );
        zustand.laueftStapel = false;
        el('stapel-start').disabled = false;
        return;
      }

      const video = await aufruf(window.klappe.createVideo(projectId, wunschname));
      if (!video) {
        zustand.laueftStapel = false;
        el('stapel-start').disabled = false;
        return;
      }
      videoId = video.id;
      videoName = video.name;
      projekteGeladen = false;
    } else {
      videoName = stapelVideoListe.find((video) => video.id === videoId)?.name || '';
    }

    auftraege.push({
      timelineId: timeline.id,
      timelineName: timeline.name,
      ziel: {
        upload: laedtHoch,
        projectId,
        projectName,
        videoId,
        videoName,
        customer: kunde,
        // Eine eingetragene Nummer gilt; leer heißt „Klappe zählt weiter" –
        // dann holt der Stapel sie sich vor dem Rendern frisch, weil sie in
        // den Dateinamen wandert.
        versionNumber: Number.isFinite(timeline.nummer) ? timeline.nummer : undefined,
        nextVersionNumber: 1,
        preset,
        wholeTimeline: el('stapel-bereich').value === 'ganz',
        archiveDir,
        isFinal:
          el('stapel-final').checked &&
          !el('stapel-final-zeile').classList.contains('versteckt'),
        // Im Stapel wird nichts an der KI-Kennzeichnung gedreht: Sie hängt am
        // Video und gilt für alle Fassungen – das gehört in den Einzeldialog,
        // wo man den Stand des Videos vor sich hat.
        aiContent: undefined,
      },
    });
  }

  el('stapel-abbruch').classList.remove('versteckt');
  el('stapel-fortschritt').classList.remove('versteckt');
  el('stapel-balken').style.width = '0%';

  const ergebnis = await aufruf(window.klappe.stapelRun(auftraege));

  zustand.laueftStapel = false;
  el('stapel-start').disabled = false;
  el('stapel-abbruch').classList.add('versteckt');
  el('stapel-fortschritt').classList.add('versteckt');

  if (ergebnis) zeigeStapelErgebnis(ergebnis);
  await ladeZustand();
}

function zeigeStapelErgebnis(ergebnis) {
  const karte = el('stapel-ergebnis');
  karte.textContent = '';
  karte.classList.remove('versteckt');

  karte.appendChild(
    textKnoten(
      'strong',
      '',
      t('{gelungen} von {anzahl} Timelines fertig{abbruch}.', {
        gelungen: ergebnis.gelungen,
        anzahl: ergebnis.ergebnisse.length,
        abbruch: ergebnis.abgebrochen ? t(' (abgebrochen)') : '',
      }),
    ),
  );

  for (const eintrag of ergebnis.ergebnisse) {
    const zeile = textKnoten('div', eintrag.ok ? 'klein' : 'warnung');
    zeile.textContent = eintrag.ok
      ? t('✓ {name} → Fassung {nummer}', {
          name: eintrag.timelineName,
          nummer: eintrag.versionNumber ?? '–',
        })
      : t('✗ {name}: {grund}', { name: eintrag.timelineName, grund: eintrag.reason });
    karte.appendChild(zeile);

    for (const hinweis of eintrag.nachtraege || []) {
      karte.appendChild(textKnoten('div', 'warnung', `   ${hinweis}`));
    }
  }

  status(
    ergebnis.gelungen === ergebnis.ergebnisse.length
      ? t('Stapel fertig.')
      : t('Stapel beendet – nicht alles ist durchgelaufen.'),
    ergebnis.gelungen === ergebnis.ergebnisse.length ? 'gut' : 'fehler',
  );
}

/* --------------------------------------------------------------- Diagnose */

/**
 * Den Bereichs-Bericht holen und anzeigen.
 *
 * Zweimal habe ich den In/Out-Export auf Vermutungen hin geändert, zweimal
 * ohne Erfolg. Statt ein drittes Mal zu raten, sammelt das Panel ein, was
 * Resolve wörtlich zurückgibt – der Bericht lässt sich kopieren und
 * weitergeben.
 */
async function diagnoseBereich() {
  const ausgabe = el('diagnose-ausgabe');
  ausgabe.classList.remove('versteckt');
  ausgabe.textContent = t('wird geprüft …');

  const bericht = await aufruf(
    window.klappe.diagnoseBereich({ preset: el('preset').value || '' }),
  );
  if (!bericht) {
    ausgabe.textContent = t('Die Diagnose ist fehlgeschlagen.');
    return;
  }
  if (!bericht.ok) {
    ausgabe.textContent = bericht.reason || t('Die Diagnose ist fehlgeschlagen.');
    return;
  }

  const zeilen = [...(bericht.zeilen || [])];

  if ((bericht.auftragsSchluessel || []).length > 0) {
    zeilen.push('', `Felder eines Render-Auftrags: ${bericht.auftragsSchluessel.join(', ')}`);
  }

  for (const versuch of bericht.versuche || []) {
    zeilen.push(
      '',
      `Versuch „${versuch.art}": gesetzt ${versuch.gesetzt}`,
      `  SetRenderSettings: ${versuch.settingsOk ? 'ja' : 'nein'}`,
      `  Auftrag meldet: ${versuch.gemeldet ?? '(nichts)'}`,
      `  SelectAllFrames im Auftrag: ${versuch.alleFrames ?? '(nicht gelesen)'}`,
    );
    if (versuch.fehler) zeilen.push(`  Fehler: ${versuch.fehler}`);
  }

  // Eine Deutung dazu, damit der Bericht nicht nur Zahlen ist. Der
  // wahrscheinlichste Fall steht zuerst: Trägt schon die Nullmessung die
  // ganze Timeline, hat das Preset „Entire Timeline" gespeichert.
  const nullmessung = (bericht.versuche || []).find((v) => v.art === 'nur Preset');
  const echte = (bericht.versuche || []).filter((v) => v.art !== 'nur Preset');
  if (nullmessung || echte.length > 0) {
    zeilen.push('', '--- Deutung ---');
    if (nullmessung?.gemeldet) {
      zeilen.push(`Preset allein meldet: ${nullmessung.gemeldet}`);
    }
    const uebernommen = echte.filter((v) => v.gesetzt === v.gemeldet);
    if (uebernommen.length > 0) {
      zeilen.push(
        `Übernommen wurde: ${uebernommen.map((v) => v.art).join(', ')}`,
        'Damit spielt das Plugin den Bereich aus – das Preset bleibt, wie es ist.',
      );
    } else if (echte.every((v) => v.gemeldet === '(fehlt)–(fehlt)')) {
      zeilen.push(
        'Die Render-Aufträge dieser Resolve-Fassung nennen MarkIn/MarkOut nicht.',
        'Dann lässt sich hier nichts nachprüfen – das Plugin setzt den Bereich',
        'trotzdem und meldet ihn im Ergebnis als „ungeprüft".',
        'Die Felder, die ein Auftrag kennt, stehen oben – bitte mitschicken.',
      );
    } else {
      zeilen.push(
        'Keiner der Versuche kam im Auftrag an – weder eine andere Zählweise noch',
        'eine andere Art, die Einstellung zu setzen. Bitte diesen Bericht',
        'weitergeben: Die Zeilen „gesetzt" gegen „Auftrag meldet" sagen, was',
        'Resolve stattdessen eingetragen hat.',
      );
    }
  }

  ausgabe.textContent = zeilen.join('\n');
  el('diagnose-kopieren').classList.remove('versteckt');
  status(t('Diagnose fertig.'), 'gut');
}

/* --------------------------------------------------------------- Aktionen */

/**
 * Aktualisieren heißt: **das Fenster neu laden**, wie Cmd+R.
 *
 * Vorher wurde nur der Zustand neu abgefragt, und das reichte nicht: Die
 * Oberfläche merkt sich einiges, was dabei stehen blieb – die Projektliste
 * (`projekteGeladen`), die geladenen Fassungen, die Kommentarliste, der Stand
 * der Ziel-Auswahl. Cmd+R wirft all das weg und liest HTML und Skript wieder
 * von der Platte; deshalb hat es getan, was der Knopf tun sollte.
 *
 * Was dabei **nicht** verloren geht: Einstellungen und Zugang liegen auf der
 * Platte, und ein laufender Upload läuft im Hauptprozess. Nur sein
 * Fortschritt hätte nach dem Neuladen niemanden mehr, der ihn anzeigt –
 * deshalb die Rückfrage.
 */
async function aktualisiere() {
  if (zustand.laueftUpload || zustand.laueftStapel) {
    status(
      t('Während eines Uploads wird nicht neu geladen – nur der Zustand wurde neu abgefragt.'),
      'fehler',
    );
    await ladeZustand();
    return;
  }
  window.location.reload();
}

async function ladeZustand() {
  const daten = await aufruf(window.klappe.state());
  if (!daten) return;

  zustand.settings = daten.settings;
  zustand.context = daten.context;
  zustand.mapping = daten.mapping;
  // Ein anderes Konto sieht andere Projekte – eine Agentur nur die ihres
  // Kunden. Die einmal geladenen Listen gelten dann nicht mehr.
  if ((zustand.user?.id || '') !== (daten.user?.id || '')) {
    projekteGeladen = false;
    el('stapel-ziel-projekt').textContent = '';
  }
  zustand.user = daten.user;
  zustand.rechte = daten.rechte ?? null;
  zustand.kontoArt = daten.kontoArt || '';
  zustand.agenturKunden = daten.agenturKunden || [];
  zustand.hasToken = daten.hasToken;

  // Sprache zuerst: Alles, was gleich gezeichnet wird, soll schon in der
  // richtigen Sprache entstehen.
  if (daten.sprache) {
    const gewechselt = zustand.sprache?.locale !== daten.sprache.locale;
    zustand.sprache = daten.sprache;
    katalog = daten.sprache.katalog || {};
    if (gewechselt || !zustand.dokumentUebersetzt) {
      uebersetzeDokument();
      zustand.dokumentUebersetzt = true;
    }
  }

  zeichneKopf();
  zeichneKontext();
  zeichneZuordnung();
  // Auch hier, nicht nur beim Öffnen des Reiters: Ein Sprachwechsel setzt das
  // feste HTML auf seinen gemerkten Urtext zurück – und damit die Aufschrift
  // des Startknopfes, die vom Upload-Haken abhängt.
  wendeRechteAn();
  zeigeUploadFelder();
  fuelleEinstellungen(daten);

  if (daten.connectionError) status(daten.connectionError, 'fehler');

  if (zustand.mapping?.versionId) await ladeKommentare();
  else zeichneKommentare();
}

async function ladeKommentare() {
  if (!zustand.mapping?.versionId) {
    zustand.kommentare = [];
    zustand.zahlen = { open: 0, resolved: 0, total: 0 };
    zeichneKommentare();
    return;
  }

  const daten = await aufruf(window.klappe.comments(zustand.mapping.versionId));
  if (!daten) return;

  zustand.kommentare = daten.comments;
  zustand.zahlen = daten.counts;
  zeichneKommentare();
}

function wechsleAnsicht(name) {
  for (const knopf of document.querySelectorAll('.reiter button')) {
    knopf.classList.toggle('aktiv', knopf.dataset.ansicht === name);
  }
  for (const ansicht of document.querySelectorAll('.ansicht')) {
    ansicht.classList.toggle('versteckt', ansicht.id !== `ansicht-${name}`);
  }
  if (name === 'hochladen') {
    if (!zustand.laueftUpload && el('ergebnis-buehne').classList.contains('versteckt')) {
      zeigeFormular(true);
      el('fortschritt').classList.add('versteckt');
    }
    void ladeHochladen();
  }
  if (name === 'stapel') void ladeStapel();
  if (name === 'einstellungen') {
    void ladePresetAuswahl();
    void ladeRenderReste();
  }
}

/* ------------------------------------------------------------- Hochladen */

let projekteGeladen = false;

/** Presets aus Resolve holen; die Filterung nach Standard/Eigen macht der Hauptprozess. */
async function ladePresets() {
  const daten = await aufruf(window.klappe.renderPresets(), { still: true });
  if (daten && Array.isArray(daten.alle) && daten.alle.length > 0) zustand.presets = daten;
  return zustand.presets;
}

async function ladeHochladen() {
  if (!zustand.hasToken) {
    status(t('Erst verbinden (Einstellungen).'), 'fehler');
    return;
  }

  const liste = (await ladePresets()).sichtbare;
  if (liste.length > 0) {
    const feld = el('preset');
    // Was gerade gewählt ist, gewinnt vor der Vorgabe: Wer im Dialog etwas
    // umstellt, will nicht bei jedem Reiterwechsel zurückgesetzt werden.
    const vorher = feld.value || zustand.settings?.defaultPreset || '';
    feld.textContent = '';
    for (const name of liste) feld.appendChild(option(name, name));
    if (vorher && [...feld.options].some((eintrag) => eintrag.value === vorher)) {
      feld.value = vorher;
    }
  }

  // Der Ablagepfad ist eine **Vorgabe** aus den Einstellungen: Er steht hier
  // vorbelegt, lässt sich für diesen einen Upload ändern und wandert dabei
  // nicht zurück in die Einstellungen. Ist im Haus einer hinterlegt, ist der
  // Haken vorbelegt – wer ihn eingetragen hat, will ihn benutzen.
  if (!el('ziel-ablage').dataset.beruehrt) {
    const vorgabe = zustand.settings?.archiveDir || '';
    el('ziel-ablage').value = vorgabe;
    el('ziel-ablage-an').checked = Boolean(vorgabe);
    zeigeAblageZeile();
  }

  const einstellungen = await aufruf(window.klappe.versionSettings(), { still: true });
  if (einstellungen) {
    zustand.fassungseinstellungen = einstellungen;
    zeichneInternZeile(einstellungen);
  }

  // Zum Schluss, damit der Haken über allem steht, was gerade eingeblendet
  // wurde: Ohne Upload gehört die interne Runde nicht in den Dialog.
  zeigeUploadFelder();

  // Die KI-Kennzeichnung schreibt am Video – dasselbe Recht wie die
  // Endfassung. Ohne es gibt es nichts zu fragen und nichts anzubieten.
  const ki = darf('setFinal')
    ? await aufruf(window.klappe.aiKinds(), { still: true })
    : { enabled: false, kinds: [] };
  if (ki) {
    zustand.kiArten = ki;
    zeichneKiZeile();
    // Die Arten stehen erst jetzt in der Liste – der Stand des Videos gehört
    // danach angewandt, sonst gäbe es nichts anzuhaken.
    uebernehmeKiVomVideo(el('ziel-video').value);
  }

  if (projekteGeladen) return;
  const projekte = await fuelleProjekte(el('ziel-projekt'), zustand.mapping?.projectId, {
    mitNeu: true,
  });
  if (!projekte) return;
  projekteGeladen = true;

  await ladeVideosFuerUpload(el('ziel-projekt').value);
}

/**
 * Die KI-Kennzeichnung. Ist sie im Workspace abgeschaltet, gehört sie gar nicht
 * in den Dialog – dieselbe Regel wie bei den internen Fassungen: erfragen statt
 * raten.
 */
function zeichneKiZeile() {
  const { enabled, kinds } = zustand.kiArten;
  el('ki-zeile').classList.toggle('versteckt', !enabled);
  if (!enabled) return;

  const liste = el('ki-arten');
  if (liste.childElementCount === 0) {
    for (const art of kinds) {
      const zeile = document.createElement('label');
      const haken = document.createElement('input');
      haken.type = 'checkbox';
      haken.value = art.id;
      zeile.appendChild(haken);
      zeile.appendChild(document.createTextNode(art.name));
      liste.appendChild(zeile);
    }
  }
  liste.classList.toggle('versteckt', !el('ziel-ki').checked);
}

/**
 * Die KI-Kennzeichnung des gewählten Videos übernehmen.
 *
 * Sie hängt am **Video**, nicht an der Fassung – steht sie an einer früheren
 * Fassung schon, gilt sie auch für diese. Der Haken muss das zeigen, bevor
 * hochgeladen wird: Sonst sähe es aus, als wäre nichts gekennzeichnet, und wer
 * ihn nicht neu setzt, nähme die Kennzeichnung beim Hochladen versehentlich
 * wieder weg.
 *
 * Der Stand wird zugleich gemerkt. Wer nichts ändert, schickt später auch
 * nichts – ein Schreibzugriff, der nichts ändert, kann nur schiefgehen.
 */
function uebernehmeKiVomVideo(videoId) {
  if (!zustand.kiArten.enabled) return;

  const video = (zustand.videos || []).find((eintrag) => eintrag.id === videoId);
  const anIds = (video?.aiKinds || []).map((art) => art.id);
  const an = Boolean(video?.aiContent);

  el('ziel-ki').checked = an;
  for (const haken of el('ki-arten').querySelectorAll('input[type="checkbox"]')) {
    haken.checked = anIds.includes(haken.value);
  }
  el('ki-arten').classList.toggle('versteckt', !an);

  zustand.kiStand = { aiContent: an, aiKindIds: [...anIds].sort() };
}

/** Weicht die Auswahl vom Stand am Video ab? Nur dann wird geschrieben. */
function kiGeaendert() {
  if (!zustand.kiArten.enabled) return false;
  const jetzt = {
    aiContent: el('ziel-ki').checked,
    aiKindIds: [...el('ki-arten').querySelectorAll('input:checked')].map((h) => h.value).sort(),
  };
  const vorher = zustand.kiStand || { aiContent: false, aiKindIds: [] };
  return (
    jetzt.aiContent !== vorher.aiContent ||
    jetzt.aiKindIds.join() !== vorher.aiKindIds.join()
  );
}

/**
 * Der Haken – oder sein Fehlen. Entschieden wird die Sache im Hauptprozess;
 * hier steht nur, was jemand davon sieht.
 */
function zeichneInternZeile(einstellungen) {
  el('intern-zeile').classList.toggle('versteckt', !einstellungen.zeigeHaken);
  el('ziel-intern').checked = Boolean(einstellungen.vorbelegt);

  const hinweis = el('intern-hinweis');
  hinweis.classList.toggle('versteckt', einstellungen.zeigeHaken);

  if (einstellungen.immerIntern) {
    hinweis.textContent = t(
      'Diese Fassung wird intern hochgeladen. Der Kunde sieht sie erst, wenn sie jemand aus dem Team freigibt.',
    );
  } else if (einstellungen.lesbar === false) {
    // Nicht „gibt es hier nicht": Die Instanz hat die interne Runde vielleicht,
    // nur dieses Konto lädt an ihr vorbei hoch.
    hinweis.textContent = t(
      'Dieses Konto lädt ohne interne Runde hoch – die Fassung ist sofort für alle sichtbar, die das Video sehen.',
    );
  } else if (!einstellungen.internalEnabled) {
    hinweis.textContent = t(
      'Diese Instanz fährt keine interne Runde – die Fassung ist sofort für alle sichtbar.',
    );
  } else {
    hinweis.textContent = '';
  }
}

/** Die Pfadzeile nur zeigen, wenn der Haken gesetzt ist. */
function zeigeAblageZeile() {
  el('ziel-ablage-zeile').classList.toggle('versteckt', !el('ziel-ablage-an').checked);
}

async function ladeVideosFuerUpload(projectId) {
  const neuesProjekt = projectId === '__neu__';
  el('neues-projekt').classList.toggle('versteckt', !neuesProjekt);

  if (neuesProjekt) {
    // Ein Projekt, das es noch nicht gibt, hat auch keine Videos. Die Auswahl
    // steht dann fest, statt eine leere Liste anzubieten.
    const feld = el('ziel-video');
    feld.textContent = '';
    feld.appendChild(option('__neu__', `➕ ${t('Neues Video anlegen')}`));
    feld.value = '__neu__';
  } else {
    // Die Videoliste trägt `aiContent` und `aiKinds` schon mit sich – dafür
    // braucht es keine zweite Anfrage.
    zustand.videos = await fuelleVideos(el('ziel-video'), projectId, {
      mitNeu: true,
      vorauswahl: zustand.mapping?.videoId,
    });
  }

  await ladeFassungenFuerUpload();
}

async function ladeFassungenFuerUpload() {
  const videoId = el('ziel-video').value;
  el('neues-video').classList.toggle('versteckt', videoId !== '__neu__');
  uebernehmeKiVomVideo(videoId);
  const fassungen = await fuelleFassungen(el('ziel-fassung'), videoId, {
    neuText: t('Neue Fassung'),
  });

  // Dieselbe Regel wie in Klappe: die nächste ganze Zahl über der höchsten.
  // Sie steht jetzt im Aufklappmenü, weil sie in den Dateinamen wandert –
  // wer sie dort liest, weiß vorher, wie die Datei heißen wird.
  zustand.naechsteNummer =
    Math.floor(Math.max(0, ...(fassungen || []).map((f) => Number(f.versionNumber) || 0))) + 1;
  const neu = el('ziel-fassung').querySelector('option[value="neu"]');
  if (neu) neu.textContent = t('Neue Fassung (v{nummer})', { nummer: zustand.naechsteNummer });

  zeigeErsetzenWarnung();
}

/**
 * Ohne Upload gibt es keine Fassung – und damit nichts zu ersetzen, nichts
 * intern zu stellen und nichts zu kennzeichnen. Was dann bliebe, ist der
 * Dateiname: Den bestimmen Projekt, Video, Nummer und Endfassung weiterhin.
 */
function zeigeUploadFelder() {
  const laedtHoch = el('ziel-upload-an').checked;
  el('nur-lokal-hinweis').classList.toggle('versteckt', laedtHoch);
  el('ki-zeile').classList.toggle('nur-mit-upload', !laedtHoch);
  el('intern-zeile').classList.toggle('nur-mit-upload', !laedtHoch);
  el('intern-hinweis').classList.toggle('nur-mit-upload', !laedtHoch);
  el('hochladen-start').textContent = laedtHoch
    ? t('Rendern und hochladen')
    : t('Rendern und ablegen');
  zeigeEndfassung();
  zeigeErsetzenWarnung();
}

/**
 * Was das Konto nicht darf, wird nicht angeboten – „Projekt anlegen" und
 * „Neues Video" entfallen schon beim Füllen der Listen, hier geht es um die
 * Haken.
 *
 * Darf es nicht hochladen, bleibt Rendern und lokal Ablegen: Der Haken steht
 * dann aus und lässt sich nicht setzen, und ein Satz sagt, warum. Kommt danach
 * ein Konto, das darf (neu gekoppelt), springt er auf die Vorgabe zurück –
 * nicht auf das erzwungene Aus.
 */
function wendeRechteAn() {
  const gesperrt = !darf('uploadVersions');
  for (const [haken, hinweis] of [
    ['ziel-upload-an', 'upload-recht-hinweis'],
    ['stapel-upload-an', 'stapel-upload-recht-hinweis'],
  ]) {
    const feld = el(haken);
    if (gesperrt) {
      feld.checked = false;
      feld.dataset.gesperrt = 'ja';
    } else if (feld.dataset.gesperrt) {
      feld.checked = true;
      delete feld.dataset.gesperrt;
    }
    feld.disabled = gesperrt;
    el(hinweis).classList.toggle('versteckt', !gesperrt);
  }
  zeigeEndfassung();
}

/**
 * Der Endfassungs-Haken – nur, wo er auch greift.
 *
 * Er wirkt doppelt: an der Fassung in Klappe und im Dateinamen (`_Vorschau`
 * oder nicht). Darf das Konto die Endfassung nicht setzen, verschwindet er
 * beim Hochladen ganz, statt einen Namen zu versprechen, den Klappe nicht
 * bestätigt. Ohne Upload ist er nur ein Teil des Dateinamens und bleibt.
 */
function zeigeEndfassung() {
  for (const [upload, zeile, haken] of [
    ['ziel-upload-an', 'final-zeile', 'ziel-final'],
    ['stapel-upload-an', 'stapel-final-zeile', 'stapel-final'],
  ]) {
    const verbergen = el(upload).checked && !darf('setFinal');
    el(zeile).classList.toggle('versteckt', verbergen);
    if (verbergen) el(haken).checked = false;
  }
}

function zeigeErsetzenWarnung() {
  const ersetzt = el('ziel-fassung').value !== 'neu' && el('ziel-upload-an').checked;
  el('ersetzen-warnung').classList.toggle('versteckt', !ersetzt);
}

/** Das Ziel, wie es im Upload-Formular steht. */
async function ermittleZiel() {
  let projectId = el('ziel-projekt').value;
  let projectName = el('ziel-projekt').selectedOptions[0]?.dataset.name || '';
  let kunde = el('ziel-projekt').selectedOptions[0]?.dataset.kunde || '';
  let videoId = el('ziel-video').value;
  let videoName = el('ziel-video').selectedOptions[0]?.dataset.name || '';

  // Eine leere Auswahl gibt es, seit nicht mehr jedes Konto „Neues Projekt"
  // angeboten bekommt: etwa eine Agentur, deren Kunde noch kein Projekt hat.
  if (!projectId && (el('ziel-upload-an').checked || videoId === '__neu__')) {
    status(t('In Klappe ist kein Projekt gewählt.'), 'fehler');
    return null;
  }
  if (!videoId && el('ziel-upload-an').checked) {
    status(t('In Klappe ist kein Video gewählt.'), 'fehler');
    return null;
  }

  // Zuerst das Projekt: Ohne seine ID lässt sich kein Video darin anlegen.
  if (projectId === '__neu__') {
    const name = el('neues-projekt-name').value.trim();
    if (!name) {
      status(t('Der Name des neuen Projekts fehlt.'), 'fehler');
      return null;
    }
    const projekt = await aufruf(
      window.klappe.createProject(name, el('neues-projekt-kunde').value.trim()),
    );
    if (!projekt) return null;
    projectId = projekt.id;
    projectName = projekt.name;
    kunde = projekt.customer || '';
    // Die Liste ist veraltet, sobald etwas dazugekommen ist.
    projekteGeladen = false;
  }

  if (videoId === '__neu__') {
    const name = el('neues-video-name').value.trim();
    if (!name) {
      status(t('Der Name des neuen Videos fehlt.'), 'fehler');
      return null;
    }
    const video = await aufruf(window.klappe.createVideo(projectId, name));
    if (!video) return null;
    videoId = video.id;
    videoName = video.name;
    projekteGeladen = false;
  }

  const laedtHoch = el('ziel-upload-an').checked;
  const fassungswahl = el('ziel-fassung').value;
  const ersetzen = laedtHoch && fassungswahl !== 'neu';

  return {
    upload: laedtHoch,
    projectId,
    projectName,
    videoId,
    videoName,
    // Der Kunde steht im Dateinamen. Er kommt aus der Auswahl, nicht aus einer
    // zweiten Anfrage – und bei einem frisch angelegten Projekt aus dem, was
    // gerade eingetippt wurde.
    customer: kunde,
    // Womit die Datei heißen soll, wenn Klappe die Nummer erst beim Anlegen
    // vergibt: die nächste ganze Zahl über der höchsten – dieselbe Regel.
    nextVersionNumber: zustand.naechsteNummer || 1,
    versionNumber: ersetzen ? Number(fassungswahl) : undefined,
    replace: ersetzen,
    internal:
      laedtHoch && zustand.fassungseinstellungen.internalEnabled && el('ziel-intern').checked,
    label: el('ziel-label').value.trim(),
    preset: el('preset').value,
    // Versteckt heißt nicht gesetzt – auch wenn er vorher angehakt war.
    isFinal: el('ziel-final').checked && !el('final-zeile').classList.contains('versteckt'),
    // `undefined` heißt „nicht anfassen" – und das gilt in zwei Fällen: wenn
    // die Kennzeichnung im Workspace abgeschaltet ist, und wenn am Video schon
    // genau das steht, was hier angehakt ist.
    aiContent: laedtHoch && kiGeaendert() ? el('ziel-ki').checked : undefined,
    aiKindIds: [...el('ki-arten').querySelectorAll('input:checked')].map((h) => h.value),
    archiveDir: el('ziel-ablage-an').checked ? el('ziel-ablage').value.trim() : '',
    wholeTimeline: el('bereich').value === 'ganz',
  };
}

async function starteUpload() {
  if (zustand.laueftUpload) return;
  if (zustand.laueftStapel) {
    status(t('Es läuft bereits ein Upload.'), 'fehler');
    return;
  }
  const ziel = await ermittleZiel();
  if (!ziel) return;
  if (!ziel.preset) {
    status(t('Es ist kein Render-Preset gewählt.'), 'fehler');
    return;
  }
  if (el('ziel-ablage-an').checked && !ziel.archiveDir) {
    status(t('Für die lokale Ablage fehlt der Ordner.'), 'fehler');
    return;
  }
  // Weder hoch noch hierher: Dann entstünde ein Master, den gleich darauf
  // niemand mehr hat.
  if (!ziel.upload && !ziel.archiveDir) {
    status(t('Ohne Upload und ohne lokale Ablage bliebe vom Rendern nichts übrig.'), 'fehler');
    return;
  }

  if (ziel.replace) {
    const sicher = window.confirm(
      `${t('Fassung {nummer} wirklich ersetzen?', { nummer: ziel.versionNumber })}\n\n${t(
        'Die Kommentare dieser Fassung verschwinden mit ihr – sie hängen an Frames eines Ausspielens, das es dann nicht mehr gibt.',
      )}`,
    );
    if (!sicher) return;
  }

  zustand.laueftUpload = true;
  el('hochladen-start').disabled = true;
  el('hochladen-abbruch').classList.remove('versteckt');
  el('fortschritt').classList.remove('versteckt');
  el('balken-fuellung').style.width = '0%';
  el('kopie-text').textContent = '';
  el('ergebnis-buehne').classList.add('versteckt');
  status('');

  const ergebnis = await aufruf(window.klappe.uploadRun(ziel));

  zustand.laueftUpload = false;
  el('hochladen-start').disabled = false;
  el('hochladen-abbruch').classList.add('versteckt');

  if (!ergebnis) return;

  // Der Balken bleibt sonst auf dem letzten Verarbeitungsstand stehen (etwa
  // 88 %), obwohl längst alles durch ist – das liest sich wie ein Abbruch.
  el('balken-fuellung').style.width = '100%';
  zeigeUploadErgebnis(ergebnis);
  await ladeZustand();
}

/**
 * Nach dem Upload hat das Formular ausgedient.
 *
 * Vorher stand das Ergebnis unten am Ende einer Seite, für die man erst
 * scrollen musste – und der wichtigste Satz („der Kunde sieht sie noch nicht")
 * stand dort, wo ihn niemand sieht. Jetzt weicht alles Vorbereitende dem
 * Ergebnis, und der Weg zurück ist ein Knopf.
 */
function zeigeFormular(sichtbar) {
  el('hochladen-formular').classList.toggle('versteckt', !sichtbar);
  el('fortschritt').classList.toggle('versteckt', !sichtbar);
  el('ergebnis-buehne').classList.toggle('versteckt', sichtbar);
}

function zeigeUploadErgebnis(ergebnis) {
  const karte = el('upload-ergebnis');
  karte.textContent = '';
  zeigeFormular(false);

  const fassung = ergebnis.version;
  karte.appendChild(
    textKnoten(
      'div',
      '',
      fassung
        ? t('Fassung {nummer} ist da ({stand}).', {
            nummer: fassung.versionNumber,
            stand: fassung.status === 'READY' ? t('fertig verarbeitet') : fassung.status,
          })
        : t('Der Master ist gerendert und abgelegt – hochgeladen wurde nichts.'),
    ),
  );

  // Bei einer internen Fassung ist der Link allein irreführend: Wer ihn
  // weitergibt, ohne freizugeben, schickt den Kunden auf eine Seite, auf der
  // die Fassung für ihn nicht existiert. Das gehört neben den Link, nicht in
  // eine Fußnote.
  if (fassung?.internal) {
    const warnung = textKnoten(
      'div',
      'warnung',
      t(
        'Diese Fassung ist intern – der Kunde sieht sie noch nicht. Erst ansehen oder den Link an die Kollegen geben; freigegeben wird sie danach in Klappe.',
      ),
    );
    karte.appendChild(warnung);
  }

  for (const hinweis of ergebnis.nachtraege || []) {
    karte.appendChild(textKnoten('div', 'warnung', hinweis));
  }

  if (ergebnis.bereich) {
    karte.appendChild(
      textKnoten(
        'div',
        'klein',
        t('Ausgespielt wurde der Bereich {von}–{bis} ({anzahl} Frames).', {
          von: ergebnis.bereich.von,
          bis: ergebnis.bereich.bis,
          anzahl: ergebnis.bereich.bis - ergebnis.bereich.von,
        }),
      ),
    );
  }

  if (ergebnis.ablage) {
    karte.appendChild(
      textKnoten(
        'div',
        ergebnis.ablage.ok ? 'klein' : 'warnung',
        ergebnis.ablage.ok
          ? t('Zweitablage: {pfad}', { pfad: ergebnis.ablage.path })
          : t('Die Zweitablage ist fehlgeschlagen: {grund}', { grund: ergebnis.ablage.reason }),
      ),
    );
  }

  const knoepfe = textKnoten('div', 'werkzeuge');

  if (ergebnis.webUrl) {
    const oeffnen = textKnoten('button', 'wichtig', t('Im Browser öffnen'));
    oeffnen.addEventListener('click', () => window.klappe.openExternal(ergebnis.webUrl));
    knoepfe.appendChild(oeffnen);

    // Zum Herumschicken an die Kollegen – aus dem Panel heraus, ohne den
    // Umweg über den Browser und die Adresszeile.
    const kopieren = textKnoten('button', '', t('Link kopieren'));
    kopieren.title = ergebnis.webUrl;
    kopieren.addEventListener('click', async () => {
      const geklappt = await aufruf(window.klappe.copyText(ergebnis.webUrl));
      if (!geklappt) return;
      kopieren.textContent = t('Kopiert');
      setTimeout(() => {
        kopieren.textContent = t('Link kopieren');
      }, 2000);
      status(
        fassung?.internal
          ? t('Link kopiert – die Kollegen sehen die Fassung, der Kunde noch nicht.')
          : t('Link kopiert.'),
        'gut',
      );
    });
    knoepfe.appendChild(kopieren);
  }


  // Marker holt Kommentare zu einer Fassung – ohne Upload gibt es keine.
  if (fassung) {
    const marker = textKnoten('button', '', t('Marker setzen'));
    marker.addEventListener('click', () => {
      wechsleAnsicht('kommentare');
      void setzeMarker();
    });
    knoepfe.appendChild(marker);
  }

  karte.appendChild(knoepfe);
  status(fassung ? t('Upload fertig.') : t('Rendern fertig.'), 'gut');
}

/* ------------------------------------------------------- Marker & Overlays */

/**
 * Ergebnis einer Timeline-Aktion anzeigen. `zeilen` sind kurze Sätze,
 * `probleme` je ein Eintrag mit `reason` – die stehen ausführlich da, weil
 * Resolve bei abgelehnten Clips selbst nicht sagt, welcher Wert ihm nicht passt.
 */
function zeigeTimelineErgebnis(titel, zeilen, probleme = []) {
  const karte = el('timeline-ergebnis');
  karte.textContent = '';
  karte.classList.remove('versteckt');

  karte.appendChild(textKnoten('strong', '', titel));
  for (const zeile of zeilen) karte.appendChild(textKnoten('div', 'klein', zeile));

  if (probleme.length > 0) {
    const liste = textKnoten('div', 'antworten');
    for (const problem of probleme) {
      liste.appendChild(textKnoten('div', 'klein', `• ${problem.reason}`));
    }
    karte.appendChild(liste);
  }
}

function versteckeTimelineErgebnis() {
  el('timeline-ergebnis').classList.add('versteckt');
}

async function setzeMarker() {
  if (!zustand.mapping?.versionId) {
    status(t('Erst eine Fassung zuordnen.'), 'fehler');
    return;
  }
  status(t('Marker werden gesetzt …'));
  versteckeTimelineErgebnis();
  const ergebnis = await aufruf(window.klappe.syncMarkers(zustand.mapping.versionId));
  if (!ergebnis) return;

  const teile = [
    t('{anzahl} neu', { anzahl: ergebnis.added }),
    t('{anzahl} geändert', { anzahl: ergebnis.replaced }),
    t('{anzahl} entfernt', { anzahl: ergebnis.removed }),
    t('{anzahl} unverändert', { anzahl: ergebnis.unchanged }),
  ];
  if (ergebnis.outOfRange > 0) {
    teile.push(
      t('{anzahl} hinter dem Timeline-Ende (nicht gesetzt)', { anzahl: ergebnis.outOfRange }),
    );
  }
  status(t('Marker: {liste}.', { liste: teile.join(', ') }), ergebnis.outOfRange > 0 ? 'fehler' : 'gut');
}

async function setzeOverlays() {
  if (!zustand.mapping?.versionId) {
    status(t('Erst eine Fassung zuordnen.'), 'fehler');
    return;
  }
  status(t('Zeichnungen werden geholt und eingefügt …'));
  versteckeTimelineErgebnis();
  const ergebnis = await aufruf(window.klappe.syncOverlays(zustand.mapping.versionId));
  if (!ergebnis) return;

  const laenge =
    ergebnis.frames > 0 ? t(' je {frames} Frame(s)', { frames: ergebnis.frames }) : '';
  const kurz = t('{eingefuegt} von {gesamt} Zeichnungen auf der Spur „{spur}"{laenge}.', {
    eingefuegt: ergebnis.inserted,
    gesamt: ergebnis.drawings,
    spur: ergebnis.track,
    laenge,
  });
  status(
    ergebnis.failed.length > 0
      ? `${kurz} ${t('{anzahl} nicht möglich.', { anzahl: ergebnis.failed.length })}`
      : kurz,
    ergebnis.failed.length > 0 ? 'fehler' : 'gut',
  );

  // Nach dem Einfügen ist die Spur sichtbar – sonst sähe man nichts.
  zustand.overlaysSichtbar = true;
  zeichneSichtbarkeitsknopf();

  if (ergebnis.failed.length > 0) {
    zeigeTimelineErgebnis(
      t('Zeichnungen einfügen'),
      [
        kurz,
        t('Spur {spur} · {anzahl} Hinweis(e):', {
          spur: ergebnis.trackIndex,
          anzahl: ergebnis.failed.length,
        }),
      ],
      ergebnis.failed,
    );
  }
}

function zeichneSichtbarkeitsknopf() {
  el('overlays-sichtbar').textContent = zustand.overlaysSichtbar
    ? t('Zeichnungen ausblenden')
    : t('Zeichnungen einblenden');
}

/**
 * Zeichnungen von Hand ein- oder ausblenden.
 *
 * Beim Ausspielen über das Panel geschieht das von selbst. Dieser Knopf ist
 * für den Export über Resolves Deliver-Seite – dort weiß das Plugin nichts
 * davon, und ein Kringel im Master fällt erst beim Kunden auf.
 */
async function schalteOverlays() {
  const ziel = !zustand.overlaysSichtbar;
  const ergebnis = await aufruf(window.klappe.setOverlaysVisible(ziel));
  if (!ergebnis) return;

  if (!ergebnis.found) {
    status(t('In dieser Timeline gibt es keine Klappe-Spur.'), 'fehler');
    return;
  }

  zustand.overlaysSichtbar = ergebnis.visible;
  zeichneSichtbarkeitsknopf();
  status(
    ergebnis.visible
      ? t('Spur „{spur}" ist wieder sichtbar.', { spur: ergebnis.track })
      : t('Spur „{spur}" ist ausgeblendet – jetzt kann von Hand exportiert werden.', {
          spur: ergebnis.track,
        }),
    'gut',
  );
}

async function raeumeAuf() {
  const sicher = window.confirm(
    `${t('Alle Klappe-Marker und Klappe-Overlays aus dieser Timeline entfernen?')}\n\n${t(
      'Fremdes Material auf der Spur bleibt unangetastet.',
    )}`,
  );
  if (!sicher) return;

  status(t('Wird aufgeräumt …'));
  const ergebnis = await aufruf(window.klappe.cleanupAll());
  if (!ergebnis) return;
  const m = ergebnis.markers;
  status(
    t('{marker} Marker und {clips} Overlay-Clips entfernt{spur}.', {
      marker: m.removed,
      clips: ergebnis.overlays.removed,
      spur: ergebnis.overlays.trackDeleted ? t(', Spur gelöscht') : '',
    }),
    m.removed === 0 && m.gefunden > 0 ? 'fehler' : 'gut',
  );

  // Ein „0 entfernt" ohne Begründung war der Grund, warum ein Fehler hier lange
  // unentdeckt blieb. Jetzt steht dabei, was gefunden und wie erkannt wurde.
  if (m.gefunden > 0 && (m.removed === 0 || m.ueberFarbe > 0 || m.misslungen.length > 0)) {
    zeigeTimelineErgebnis(t('Aufräumen'), [
      t('{gefunden} Marker in der Timeline, {kennung} mit Klappe-Kennung.', {
        gefunden: m.gefunden,
        kennung: m.ueberKennung,
      }),
      m.ueberFarbe > 0
        ? t('{anzahl} über die Farbe erkannt – diese Resolve-Fassung gibt die Kennung nicht zurück.', {
            anzahl: m.ueberFarbe,
          })
        : '',
      m.misslungen.length > 0
        ? t('Nicht löschbar bei Frame: {frames}', { frames: m.misslungen.join(', ') })
        : '',
    ].filter(Boolean));
  }
}

/* ---------------------------------------------------------- Einstellungen */

function fuelleFarben(feld, wert) {
  if (feld.options.length === 0) {
    for (const farbe of MARKER_FARBEN) feld.appendChild(option(farbe, farbe));
  }
  feld.value = wert;
}

/**
 * Die Preset-Auswahl. Resolve bringt mehrere Dutzend mit – hier wird
 * angehakt, was im Upload-Dialog stehen soll.
 */
async function ladePresetAuswahl(neuEinlesen = false) {
  const liste = el('preset-liste');
  const hinweis = el('preset-hinweis');

  if (zustand.presets.alle.length === 0 || neuEinlesen) await ladePresets();
  const { standard, eigene } = zustand.presets;

  if (standard.length === 0 && eigene.length === 0) {
    liste.textContent = '';
    hinweis.textContent = t(
      'Resolve liefert gerade keine Presets – dafür muss ein Projekt geöffnet sein.',
    );
    return;
  }

  const modus = zustand.settings?.standardPresetsMode || 'keine';
  const gewaehlt = new Set(zustand.settings?.renderPresetsStandard || []);

  const sichtbareStandard =
    modus === 'alle' ? standard.length : modus === 'keine' ? 0 : gewaehlt.size;
  hinweis.textContent = t(
    '{eigene} eigene Presets (immer dabei) · {sichtbar} von {gesamt} mitgelieferten.',
    { eigene: eigene.length, sichtbar: sichtbareStandard, gesamt: standard.length },
  );

  liste.textContent = '';

  if (eigene.length > 0) {
    liste.appendChild(textKnoten('div', 'gruppentitel', t('Eigene Presets (immer dabei)')));
    for (const name of eigene) {
      liste.appendChild(textKnoten('div', 'festeintrag', `✓ ${name}`));
    }
  }

  if (standard.length > 0) {
    liste.appendChild(textKnoten('div', 'gruppentitel', t('Mitgelieferte Presets von Resolve')));
    for (const name of standard) {
      const zeile = document.createElement('label');
      const haken = document.createElement('input');
      haken.type = 'checkbox';
      haken.value = name;
      haken.checked = modus === 'alle' || (modus === 'auswahl' && gewaehlt.has(name));
      zeile.appendChild(haken);
      zeile.appendChild(document.createTextNode(name));
      liste.appendChild(zeile);
    }
  }

  zeichnePresetVorgabe();
}

/**
 * Das vorgewählte Preset. Zur Wahl steht, was auch im Upload-Dialog steht –
 * eins vorzuwählen, das dort gar nicht auftaucht, wäre eine Falle.
 */
function zeichnePresetVorgabe() {
  const feld = el('preset-vorgabe');
  const vorgabe = zustand.settings?.defaultPreset || '';

  feld.textContent = '';
  feld.appendChild(option('', `— ${t('das erste der Liste')} —`));
  for (const name of zustand.presets.sichtbare) feld.appendChild(option(name, name));

  if (vorgabe && [...feld.options].some((eintrag) => eintrag.value === vorgabe)) {
    feld.value = vorgabe;
  } else if (vorgabe) {
    // Das gemerkte Preset gibt es nicht mehr oder es ist gerade ausgeblendet.
    // Das gehört gesagt, nicht stillschweigend auf „erstes" gedreht.
    feld.appendChild(option(vorgabe, `${vorgabe} (${t('nicht in der Liste')})`));
    feld.value = vorgabe;
  }
}

function setzeAllePresets(angehakt) {
  for (const haken of el('preset-liste').querySelectorAll('input[type="checkbox"]')) {
    haken.checked = angehakt;
  }
}

async function speicherePresets() {
  const haken = [...el('preset-liste').querySelectorAll('input[type="checkbox"]')];
  const gewaehlt = haken.filter((eintrag) => eintrag.checked).map((eintrag) => eintrag.value);

  // Der Modus wird aus den Haken abgelesen, statt ihn zusätzlich abzufragen.
  // „Alles angehakt" heißt bewusst `alle` und nicht „genau diese Liste": Sonst
  // stünde die Liste von heute fest, und ein Preset aus einer künftigen
  // Resolve-Fassung tauchte nie auf.
  let modus = 'auswahl';
  if (gewaehlt.length === 0) modus = 'keine';
  else if (gewaehlt.length === haken.length) modus = 'alle';

  const gespeichert = await aufruf(
    window.klappe.saveConfig({
      standardPresetsMode: modus,
      renderPresetsStandard: modus === 'auswahl' ? gewaehlt : [],
      defaultPreset: el('preset-vorgabe').value,
    }),
  );
  if (!gespeichert) return;

  zustand.settings = gespeichert;
  await ladePresetAuswahl();
  // Die Auswahl im Upload-Dialog gleich mitziehen, sonst steht dort noch die
  // alte Liste, bis jemand den Reiter wechselt.
  el('preset').textContent = '';
  await ladeHochladen();

  const meldung = {
    keine: t('Nur eigene Presets im Upload-Dialog.'),
    alle: t('Alle Presets im Upload-Dialog.'),
    auswahl: t('{anzahl} mitgelieferte Presets dazu (eigene sind immer dabei).', {
      anzahl: gewaehlt.length,
    }),
  };
  const vorgabe = gespeichert.defaultPreset
    ? ` ${t('Vorgewählt: {preset}.', { preset: gespeichert.defaultPreset })}`
    : '';
  status(`${meldung[modus]}${vorgabe}`, 'gut');
}

function fuelleEinstellungen(daten) {
  const s = daten.settings;
  el('server-url').value = s.serverUrl;
  el('overlay-pfad').value = s.overlayPath;
  el('mapping-pfad').value = s.mappingPath;
  el('render-pfad').value = s.renderDir;
  el('ablage-pfad').value = s.archiveDir;
  el('overlay-frames').value = s.overlayFrames;
  el('intern-modus').value = s.internalMode;
  el('sprache').value = s.language;

  // Woher die Sprache kommt, gehört dazu: Sonst ist „Automatisch" eine Black
  // Box, und niemand weiß, warum das Panel plötzlich Englisch spricht.
  const herkunft = {
    einstellung: t('aus dieser Einstellung'),
    konto: t('aus deinem Klappe-Konto'),
    instanz: t('aus der Vorgabe der Instanz'),
    system: t('aus der Systemsprache dieses Rechners'),
    rueckfall: t('Rückfall, solange nichts bekannt ist'),
  };
  el('sprache-herkunft').textContent = daten.sprache
    ? `${daten.sprache.locale.toUpperCase()} — ${herkunft[daten.sprache.quelle] || ''}`
    : '';
  el('allgemeine-marker').checked = Boolean(s.markGeneralComments);
  el('projektliste-format').value = s.projectListFormat || '';
  el('projektnummer-feld').value = s.projectNumberField || '';
  fuelleFarben(el('farbe-offen'), s.markerColor);
  fuelleFarben(el('farbe-erledigt'), s.markerColorResolved);

  el('trennen').classList.toggle('versteckt', !daten.hasToken);
  el('verbinden').classList.toggle('versteckt', daten.hasToken);

  el('token-ablage').textContent = daten.hasToken
    ? t('Zugang liegt {ort} · Gerätename: {name}', {
        ort:
          daten.tokenStorage === 'schluesselbund'
            ? t('im Schlüsselbund')
            : t('in einer Datei mit engen Rechten'),
        name: daten.clientName,
      })
    : '';

  // Der Stand gehört sichtbar hin: Nach einer Neuinstallation läuft der
  // Hauptprozess bis zum Neustart des Plugins weiter mit dem alten Code, und
  // das sieht man der Oberfläche nicht an.
  el('bau-stand').textContent = daten.build
    ? t('Plugin {version}, installiert am {zeitpunkt}', {
        version: daten.build.version,
        zeitpunkt: zeitpunkt(daten.build.installiert) || '?',
      })
    : '';

  el('pfad-hinweis').textContent = t('Zuordnung: {zuordnung} · Zeichnungen: {zeichnungen}', {
    zuordnung: daten.mappingFile,
    zeichnungen: daten.overlayDir,
  });
}

/** Bytes so schreiben, wie man sie am Schnittplatz liest. */
function bytes(wert) {
  const einheiten = ['B', 'KB', 'MB', 'GB', 'TB'];
  let zahl = Number(wert) || 0;
  let stufe = 0;
  while (zahl >= 1024 && stufe < einheiten.length - 1) {
    zahl /= 1024;
    stufe += 1;
  }
  return `${zahl.toFixed(zahl >= 10 || stufe === 0 ? 0 : 1)} ${einheiten[stufe]}`;
}

/**
 * Was liegt im Zwischenordner? Nach einem abgebrochenen Upload bleibt der
 * gerenderte Master absichtlich liegen – dann soll aber auch jemand davon
 * erfahren, statt es erst zu merken, wenn die Platte voll ist.
 */
async function ladeRenderReste() {
  const stand = await aufruf(window.klappe.rendersStatus(), { still: true });
  const hinweis = el('renders-hinweis');
  const liste = el('renders-liste');

  if (!stand) {
    hinweis.textContent = t('Der Zwischenordner ließ sich nicht prüfen.');
    return;
  }

  if (stand.anzahl === 0) {
    hinweis.textContent = t('{ordner} — nichts liegen geblieben.', { ordner: stand.ordner });
    liste.classList.add('versteckt');
    liste.textContent = '';
    return;
  }

  hinweis.textContent = t(
    '{ordner} — {anzahl} Datei(en), {platz}. Reste älter als {stunden} Stunden verschwinden beim nächsten Upload von selbst.',
    {
      ordner: stand.ordner,
      anzahl: stand.anzahl,
      platz: bytes(stand.bytes),
      stunden: stand.maxAlterStunden,
    },
  );

  liste.textContent = '';
  liste.classList.remove('versteckt');
  for (const eintrag of stand.dateien) {
    const name = eintrag.pfad.split('/').pop();
    liste.appendChild(
      textKnoten(
        'div',
        'festeintrag',
        `${eintrag.inArbeit ? '⏳' : '•'} ${name} — ${bytes(eintrag.bytes)}${
          eintrag.timeline ? ` (${eintrag.timeline})` : ''
        }`,
      ),
    );
  }
}

async function speicherePfade() {
  const gespeichert = await aufruf(
    window.klappe.saveConfig({
      overlayPath: el('overlay-pfad').value.trim(),
      mappingPath: el('mapping-pfad').value.trim(),
      renderDir: el('render-pfad').value.trim(),
      archiveDir: el('ablage-pfad').value.trim(),
      overlayFrames: Number(el('overlay-frames').value) || 1,
      markerColor: el('farbe-offen').value,
      markerColorResolved: el('farbe-erledigt').value,
      markGeneralComments: el('allgemeine-marker').checked,
      projectListFormat: el('projektliste-format').value.trim(),
      projectNumberField: el('projektnummer-feld').value.trim(),
    }),
  );
  if (gespeichert) {
    status(t('Einstellungen gespeichert.'), 'gut');
    await ladeZustand();
    // Die Listen tragen die neue Beschriftung erst, wenn sie neu gebaut sind.
    projekteGeladen = false;
  }
}

async function starteKopplung() {
  const adresse = el('server-url').value.trim();
  if (!adresse) {
    status(t('Erst die Adresse der Klappe-Instanz eintragen.'), 'fehler');
    return;
  }
  await aufruf(window.klappe.saveConfig({ serverUrl: adresse }));

  const kopplung = await aufruf(window.klappe.pairStart());
  if (!kopplung) return;

  el('kopplung').classList.remove('versteckt');
  el('benutzercode').textContent = kopplung.userCode;
  el('kopplung-status').textContent = t('Gilt {minuten} Minuten. Gerätename: {name}', {
    minuten: Math.round(kopplung.expiresInSeconds / 60),
    name: kopplung.clientName,
  });
  el('kopplung-browser').onclick = () =>
    window.klappe.openExternal(kopplung.verificationUrlComplete || kopplung.verificationUrl);

  // Direkt aufmachen: Wer am Schnittplatz sitzt, hat den Browser danebenstehen.
  await window.klappe.openExternal(kopplung.verificationUrlComplete || kopplung.verificationUrl);
  status(t('Im Browser bestätigen – das Panel wartet.'));
}

/* ------------------------------------------------------------ Verdrahtung */

function verdrahte() {
  for (const knopf of document.querySelectorAll('.reiter button')) {
    knopf.addEventListener('click', () => wechsleAnsicht(knopf.dataset.ansicht));
  }

  el('kontext-neu').addEventListener('click', aktualisiere);
  el('stapel-laden').addEventListener('click', ladeStapelTimelines);
  el('stapel-alle').addEventListener('click', () => alleStapel(true));
  el('stapel-keine').addEventListener('click', () => alleStapel(false));
  el('stapel-start').addEventListener('click', starteStapel);
  el('stapel-abbruch').addEventListener('click', () => window.klappe.uploadAbort());
  el('stapel-ziel-projekt').addEventListener('change', zeichneStapelListe);
  el('stapel-upload-an').addEventListener('change', zeigeEndfassung);
  el('stapel-ablage-an').addEventListener('change', () => {
    zeigeStapelAblage();
    el('stapel-ablage').dataset.beruehrt = 'ja';
  });
  el('stapel-ablage').addEventListener('input', (ereignis) => {
    ereignis.target.dataset.beruehrt = 'ja';
  });
  el('stapel-ablage-waehlen').addEventListener('click', async (ereignis) => {
    ereignis.preventDefault();
    const pfad = await aufruf(window.klappe.pickFolder(t('Ordner für die Zweitablage')));
    if (!pfad) return;
    el('stapel-ablage').value = pfad;
    el('stapel-ablage').dataset.beruehrt = 'ja';
    el('stapel-ablage-an').checked = true;
    zeigeStapelAblage();
  });
  el('diagnose-bereich').addEventListener('click', diagnoseBereich);
  el('diagnose-kopieren').addEventListener('click', async () => {
    const geklappt = await aufruf(window.klappe.copyText(el('diagnose-ausgabe').textContent));
    if (geklappt) status(t('Bericht kopiert.'), 'gut');
  });
  el('kommentare-neu').addEventListener('click', ladeKommentare);
  el('marker-setzen').addEventListener('click', setzeMarker);
  el('overlays-setzen').addEventListener('click', setzeOverlays);
  el('overlays-sichtbar').addEventListener('click', schalteOverlays);
  el('alles-weg').addEventListener('click', raeumeAuf);

  for (const feld of document.querySelectorAll('input[name="filter"]')) {
    feld.addEventListener('change', zeichneKommentare);
  }

  // Zuordnen
  el('zu-projekt').addEventListener('change', async (event) => {
    await fuelleVideos(el('zu-video'), event.target.value);
    await fuelleFassungen(el('zu-fassung'), el('zu-video').value);
  });
  el('zu-video').addEventListener('change', (event) =>
    fuelleFassungen(el('zu-fassung'), event.target.value),
  );
  el('zu-uebernehmen').addEventListener('click', uebernehmeZuordnung);
  el('zu-aus-inout').addEventListener('click', renderAnfangAusInOut);
  el('zu-abbrechen').addEventListener('click', schliesseZuordnen);

  // Hochladen
  el('ziel-projekt').addEventListener('change', (event) =>
    ladeVideosFuerUpload(event.target.value),
  );
  el('ziel-video').addEventListener('change', ladeFassungenFuerUpload);
  el('ziel-fassung').addEventListener('change', zeigeErsetzenWarnung);
  el('ziel-ki').addEventListener('change', () => {
    el('ki-arten').classList.toggle('versteckt', !el('ziel-ki').checked);
  });
  el('ziel-upload-an').addEventListener('change', zeigeUploadFelder);
  el('ziel-ablage-an').addEventListener('change', () => {
    zeigeAblageZeile();
    el('ziel-ablage').dataset.beruehrt = 'ja';
  });
  el('ziel-ablage').addEventListener('input', (ereignis) => {
    // Ab der ersten Eingabe nicht mehr aus den Einstellungen überschreiben.
    ereignis.target.dataset.beruehrt = 'ja';
  });
  el('ziel-ablage-waehlen').addEventListener('click', async (ereignis) => {
    ereignis.preventDefault();
    const pfad = await aufruf(window.klappe.pickFolder(t('Ordner für die Zweitablage')));
    if (!pfad) return;
    el('ziel-ablage').value = pfad;
    el('ziel-ablage').dataset.beruehrt = 'ja';
  });

  el('hochladen-start').addEventListener('click', starteUpload);
  el('neuer-lauf').addEventListener('click', () => {
    zeigeFormular(true);
    el('balken-fuellung').style.width = '0%';
    el('fortschritt-text').textContent = '';
    el('kopie-text').textContent = '';
    el('fortschritt').classList.add('versteckt');
    status('');
  });
  el('hochladen-abbruch').addEventListener('click', async () => {
    await window.klappe.uploadAbort();
    status(t('Abbruch angefordert – der angefangene Upload lässt sich später fortsetzen.'));
  });

  // Einstellungen
  el('server-speichern').addEventListener('click', async () => {
    const gespeichert = await aufruf(
      window.klappe.saveConfig({ serverUrl: el('server-url').value.trim() }),
    );
    if (gespeichert) {
      status(t('Adresse gespeichert.'), 'gut');
      await ladeZustand();
    }
  });

  el('verbinden').addEventListener('click', starteKopplung);
  el('kopplung-abbruch').addEventListener('click', async () => {
    await window.klappe.pairCancel();
    el('kopplung').classList.add('versteckt');
    status(t('Kopplung abgebrochen.'));
  });

  el('trennen').addEventListener('click', async () => {
    if (!window.confirm(t('Verbindung zu Klappe trennen?'))) return;
    const ergebnis = await aufruf(window.klappe.disconnect());
    if (ergebnis) {
      status(
        ergebnis.serverSide
          ? t('Getrennt – das Gerät ist auch in Klappe entfernt.')
          : t(
              'Lokal getrennt. In Klappe steht das Gerät ggf. noch unter „Mein Konto → Verbundene Geräte".',
            ),
        'gut',
      );
      await ladeZustand();
    }
  });

  el('sprache').addEventListener('change', async (ereignis) => {
    const gespeichert = await aufruf(window.klappe.saveConfig({ language: ereignis.target.value }));
    if (!gespeichert) return;
    // `ladeZustand` holt die Sprache neu, übersetzt das Dokument und zeichnet
    // alles noch einmal – dadurch springt das Panel sofort um.
    await ladeZustand();
    status(t('Sprache umgestellt.'), 'gut');
  });

  el('intern-speichern').addEventListener('click', async () => {
    const gespeichert = await aufruf(
      window.klappe.saveConfig({ internalMode: el('intern-modus').value }),
    );
    if (!gespeichert) return;
    zustand.settings = gespeichert;
    await ladeHochladen();
    status(
      gespeichert.internalMode === 'immer'
        ? t('Fassungen werden ab jetzt immer intern hochgeladen.')
        : t('Der Haken im Upload-Dialog entscheidet ab jetzt je Fassung.'),
      'gut',
    );
  });

  el('presets-speichern').addEventListener('click', speicherePresets);
  el('presets-alle').addEventListener('click', () => setzeAllePresets(true));
  el('presets-keine').addEventListener('click', () => setzeAllePresets(false));
  el('presets-neu').addEventListener('click', () => ladePresetAuswahl(true));

  el('pfade-speichern').addEventListener('click', speicherePfade);

  el('renders-pruefen').addEventListener('click', ladeRenderReste);
  el('renders-aufraeumen').addEventListener('click', async () => {
    const sicher = window.confirm(
      `${t('Alle liegen gebliebenen Zwischen-Master löschen?')}\n\n${t(
        'Was gerade hochgeladen wird, bleibt unangetastet. Die Dateien in Klappe sind davon nicht betroffen – das hier ist nur der Renderordner.',
      )}`,
    );
    if (!sicher) return;

    const ergebnis = await aufruf(window.klappe.rendersCleanup(true));
    if (!ergebnis) return;
    status(
      ergebnis.geloescht > 0
        ? t('{anzahl} Datei(en) gelöscht, {platz} frei.', {
            anzahl: ergebnis.geloescht,
            platz: bytes(ergebnis.bytes),
          })
        : t('Nichts zu löschen.'),
      'gut',
    );
    await ladeRenderReste();
  });

  for (const knopf of document.querySelectorAll('button[data-pfad]')) {
    knopf.addEventListener('click', async (event) => {
      event.preventDefault();
      const pfad = await aufruf(window.klappe.pickFolder(t('Ordner wählen')));
      if (!pfad) return;
      const feld = {
        overlayPath: 'overlay-pfad',
        mappingPath: 'mapping-pfad',
        renderDir: 'render-pfad',
        archiveDir: 'ablage-pfad',
      }[knopf.dataset.pfad];
      el(feld).value = pfad;
    });
  }

  window.klappe.onEvent((ereignis) => {
    if (ereignis.type === 'upload:progress') {
      // Die Zweitablage läuft gleichzeitig und bekommt deshalb eine eigene
      // Zeile – sonst überschrieben sich die beiden Meldungen gegenseitig.
      if (ereignis.phase === 'kopie') {
        el('kopie-text').textContent = ereignis.text || '';
      } else {
        el('balken-fuellung').style.width = `${ereignis.percent || 0}%`;
        el('fortschritt-text').textContent = ereignis.text || '';
      }

      // Im Stapel läuft dasselbe Ereignis durch, nur steht `stapel` dabei:
      // welche Timeline von wie vielen. Das gehört in den Stapel-Reiter, der
      // seinen eigenen Balken hat – der des Upload-Reiters ist dort nicht zu
      // sehen.
      if (ereignis.stapel) {
        el('stapel-balken').style.width = `${ereignis.percent || 0}%`;
        el('stapel-wo').textContent = t('Timeline {nummer} von {anzahl}: {name}', {
          nummer: ereignis.stapel.nummer,
          anzahl: ereignis.stapel.anzahl,
          name: ereignis.stapel.timeline,
        });
        el('stapel-text').textContent = ereignis.text || '';
      }
    }
    if (ereignis.type === 'pair:tick') {
      el('kopplung-status').textContent = t('Warte auf Bestätigung … noch {sekunden} s', {
        sekunden: ereignis.secondsLeft,
      });
    }
    if (ereignis.type === 'pair:done') {
      el('kopplung').classList.add('versteckt');
      status(t('Verbunden als {name}.', { name: ereignis.user?.name || ereignis.name }), 'gut');
      void ladeZustand();
    }
    if (ereignis.type === 'pair:failed') {
      el('kopplung').classList.add('versteckt');
      status(ereignis.error, 'fehler');
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  verdrahte();
  void ladeZustand();
});
