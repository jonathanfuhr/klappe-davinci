/**
 * Electron-Hauptprozess.
 *
 * Hier läuft alles, was Node braucht: Dateien, Schlüsselbund, HTTP und die
 * Resolve-Scripting-API. Der Renderer ist reine Anzeige und kommt an nichts
 * davon heran – Resolve fährt seit Version 19.0.2 mit `sandbox` und
 * `contextIsolation`, und das ist gut so.
 *
 * Jeder IPC-Aufruf antwortet mit `{ ok, data }` bzw. `{ ok: false, error }`.
 * Ausnahmen über die Prozessgrenze zu werfen kostet die Zusatzfelder eines
 * `KlappeError` – und genau die (401 gegen 403!) will das Panel anzeigen.
 */

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, clipboard, dialog, ipcMain, shell } = require('electron');

const annotation = require('./annotation.js');
const api = require('./api.js');
const auth = require('./auth.js');
const comments = require('./comments.js');
const config = require('./config.js');
const frames = require('./frames.js');
const i18n = require('./i18n.js');
const { t } = i18n;
const mapping = require('./mapping.js');
const markers = require('./markers.js');
const overlays = require('./overlays.js');
const presets = require('./presets.js');
const rechte = require('./rechte.js');
const renders = require('./renders.js');
const resolveBridge = require('./resolve.js');
const secrets = require('./secrets.js');
const upload = require('./upload.js');

let mainWindow = null;

/* --------------------------------------------------------------- Fenster */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 520,
    height: 860,
    minWidth: 420,
    minHeight: 560,
    useContentSize: true,
    title: 'Klappe',
    backgroundColor: '#1c1c1e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.setMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'ui', 'index.html'));

  /**
   * Das Fenster zu schließen beendet das Plugin – mitten in einem Upload wäre
   * das teuer: Die Übertragung stirbt, die Overlay-Spur bliebe ausgeblendet
   * und der Zwischen-Master läge als „wird gerade benutzt" für immer im
   * Renderordner. Also erst fragen, dann sauber abbrechen.
   */
  let schliessenErzwingen = false;

  mainWindow.on('close', (event) => {
    if (schliessenErzwingen || !upload.laeuft()) {
      app.quit();
      return;
    }

    event.preventDefault();

    const wahl = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      buttons: [t('Weiter hochladen'), t('Abbrechen und schließen')],
      defaultId: 0,
      cancelId: 0,
      message: t('Es läuft noch ein Upload nach Klappe.'),
      detail: t(
        'Beim Schließen wird er abgebrochen. Die bereits übertragenen Daten verwirft Klappe; der gerenderte Zwischen-Master bleibt liegen, sodass ein zweiter Anlauf nicht noch einmal rendern muss.',
      ),
    });

    if (wahl === 0) return;

    void (async () => {
      await upload.abbrechenUndWarten();
      schliessenErzwingen = true;
      mainWindow.close();
    })();
  });

  // Der Rasterizer für Zeichnungen braucht einen Canvas – den gibt es nur im
  // Renderer. Wir reichen die Striche hinüber und bekommen ein PNG zurück.
  annotation.setRasterizer(async (payload) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      throw new Error(t('Das Panel-Fenster ist geschlossen.'));
    }
    return mainWindow.webContents.executeJavaScript(
      `${annotation.RASTERIZER_SOURCE}(${JSON.stringify(payload)})`,
    );
  });
}

/* ---------------------------------------------------------------- Sprache */

/**
 * Welche Sprache gilt gerade?
 *
 * Gefragt wird bei jedem Zustandsabgleich neu – die Antwort kann sich ändern,
 * ohne dass das Plugin etwas davon mitbekäme: durch eine Kopplung, durch das
 * Umstellen im Klappe-Konto oder durch eine neue Vorgabe der Instanz.
 *
 * Die beiden Serverfragen dürfen scheitern, ohne dass etwas passiert. Genau
 * dafür gibt es die weiteren Stufen der Kette.
 */
async function spracheBestimmen() {
  const settings = config.read();
  let kontoLocale = null;
  let instanzLocale = null;

  if (settings.serverUrl) {
    if (secrets.hasToken()) {
      try {
        const me = await auth.me();
        kontoLocale = me?.locale || null;
      } catch {
        /* Nicht erreichbar oder Token entzogen – dann die nächste Stufe. */
      }
    }
    try {
      // Ohne Token: `/v1/branding` ist öffentlich, und mit `Authorization` im
      // Kopf würde die Anfrage bei abgeschaltetem API-Zugriff auf 403 laufen.
      const branding = await api.get('/v1/branding', { token: null });
      instanzLocale = branding?.defaultLocale || null;
    } catch {
      /* dito */
    }
  }

  const entscheidung = i18n.bestimmen({
    einstellung: settings.language === 'auto' ? null : settings.language,
    kontoLocale,
    instanzLocale,
    systemLocale: app.getLocale(),
  });

  i18n.setLocale(entscheidung.locale);
  return { ...entscheidung, katalog: i18n.katalog(), namen: i18n.LOCALE_NAMES };
}

/**
 * Welcher Stand läuft gerade?
 *
 * Das Panel liest sein HTML beim Öffnen frisch von der Platte, der
 * Hauptprozess aber lädt seinen Code nur beim Start des Plugins. Wer nach
 * einer Neuinstallation nur das Fenster schließt und wieder öffnet, kann
 * deshalb eine neue Oberfläche vor altem Verhalten haben – und sucht den
 * Fehler an der falschen Stelle. Genau einmal passiert; seitdem steht der
 * Stand in den Einstellungen.
 */
function bauStand() {
  try {
    // eslint-disable-next-line global-require
    const paket = require('../package.json');
    const datei = fs.statSync(path.join(__dirname, 'main.js'));
    return { version: paket.version, installiert: datei.mtime.toISOString() };
  } catch {
    return { version: '?', installiert: '' };
  }
}

/** Ereignis ans Panel schicken – Fortschritt, Kopplungsstand, Hinweise. */
function emit(type, payload = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('klappe:event', { type, ...payload });
}

/* ------------------------------------------------------------------- IPC */

/**
 * Registriert einen Aufruf und packt Fehler in eine Antwort, die das Panel
 * anzeigen kann – mit Status und Code, damit „neu koppeln" und „das kann nur
 * der Administrator" unterscheidbar bleiben.
 */
function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (error) {
      return {
        ok: false,
        error: error?.message || String(error),
        code: error?.code || '',
        status: error?.status || 0,
      };
    }
  });
}

function registerHandlers() {
  /* -------------------------------------------------- Zustand & Einstellungen */

  handle('klappe:state', async () => {
    // Erst die Sprache, dann alles andere: Die Meldungen, die gleich entstehen
    // (etwa „In Resolve ist kein Projekt geöffnet."), sollen schon in der
    // richtigen Sprache herauskommen.
    const sprache = await spracheBestimmen();

    const settings = config.read();
    const context = await resolveBridge.context();
    const entry = context.ok ? mapping.get(context.timelineId) : null;

    let user = null;
    let connectionError = '';
    if (settings.serverUrl && secrets.hasToken()) {
      try {
        user = await auth.me();
      } catch (error) {
        connectionError = error.message;
        if (error.status === 401) user = null;
      }
    }
    // Der Hauptprozess entscheidet mit denselben Rechten wie die Oberfläche.
    // Ohne Konto: vergessen, dann fragt der nächste Upload selbst nach.
    upload.merkeRechte(user);

    return {
      settings,
      sprache,
      hasToken: secrets.hasToken(),
      tokenStorage: secrets.storageKind(),
      user,
      // `null` heißt „nicht bekannt" (gestörte Verbindung) – dann bleibt die
      // Oberfläche, wie sie war, und der Server entscheidet.
      rechte: user ? rechte.aus(user) : null,
      kontoArt: rechte.kontoArt(user),
      agenturKunden: rechte.agenturKunden(user),
      connectionError,
      context,
      mapping: entry,
      mappingFile: mapping.file(),
      overlayDir: config.overlayDir(settings),
      clientName: auth.clientName(),
      build: bauStand(),
    };
  });

  handle('klappe:config:save', async (patch) => config.update(patch));

  handle('klappe:pickFolder', async (title) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: title || t('Ordner wählen'),
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled ? '' : result.filePaths[0];
  });

  handle('klappe:open', async (url) => {
    await shell.openExternal(url);
    return true;
  });

  // Über den Hauptprozess und nicht über `navigator.clipboard`: Im
  // abgeschotteten Renderer hängt das an Berechtigungen und einer Geste, hier
  // ist es einfach ein Aufruf.
  handle('klappe:clipboard', async (text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  /* ------------------------------------------------------------- Kopplung */

  handle('klappe:pair:start', async () => {
    // Ein neues Konto bringt eigene Rechte mit – die alten gelten nicht weiter.
    upload.merkeRechte(null);
    const started = await auth.start();

    // Nicht warten: Das Panel zeigt den Code sofort, die Abholung läuft
    // nebenher und meldet sich per Ereignis.
    auth
      .waitForToken((secondsLeft) => emit('pair:tick', { secondsLeft }))
      .then((result) => emit('pair:done', { name: result.name, user: result.user }))
      .catch((error) => emit('pair:failed', { error: error.message, code: error.code || '' }));

    return started;
  });

  handle('klappe:pair:cancel', async () => {
    auth.cancel();
    return true;
  });

  handle('klappe:disconnect', async () => {
    upload.merkeRechte(null);
    return auth.disconnect();
  });

  /* --------------------------------------------------------------- Resolve */

  handle('klappe:resolve:context', async () => resolveBridge.context());
  handle('klappe:render:presets', async () => {
    const alle = await resolveBridge.renderPresets();
    const settings = config.read();
    return {
      alle,
      ...presets.teile(alle, settings.standardPresetsExtra),
      modus: settings.standardPresetsMode,
      sichtbare: presets.sichtbare(alle, {
        modus: settings.standardPresetsMode,
        erlaubteStandard: settings.renderPresetsStandard,
        extra: settings.standardPresetsExtra,
      }),
    };
  });

  handle('klappe:seek', async (commentFrame) => {
    const context = await resolveBridge.context();
    if (!context.ok) throw new Error(context.reason);

    const entry = mapping.get(context.timelineId);
    const timecode = frames.commentFrameToTimecode(commentFrame, {
      renderIn: mapping.renderIn(entry),
      timelineStart: context.startFrame,
      fps: context.frameRate,
      dropFrame: context.dropFrame,
    });
    if (!timecode) throw new Error(t('Die Framerate der Timeline ist nicht lesbar.'));

    const moved = await resolveBridge.setCurrentTimecode(timecode);
    return { timecode, moved };
  });

  /* ------------------------------------------------------- Ziel und Upload */

  handle('klappe:targets:projects', async (optionen) => upload.projects(optionen || {}));
  handle('klappe:targets:videos', async (projectId) => upload.videos(projectId));
  handle('klappe:targets:versions', async (videoId) => upload.versions(videoId));
  handle('klappe:targets:createProject', async (name, customer) =>
    upload.createProject(name, customer),
  );
  handle('klappe:targets:createVideo', async (projectId, name, description) =>
    upload.createVideo(projectId, name, description),
  );
  handle('klappe:targets:settings', async () => upload.versionSettings());
  handle('klappe:targets:aiKinds', async () => upload.aiKinds());

  handle('klappe:upload:run', async (options) =>
    upload.run(options, (progress) => emit('upload:progress', progress)),
  );
  handle('klappe:upload:abort', async () => upload.abort());

  handle('klappe:stapel:timelines', async () => upload.stapelTimelines());
  handle('klappe:stapel:run', async (auftraege) =>
    upload.runBatch(auftraege, (progress) => emit('upload:progress', progress)),
  );

  // Diagnose: Was sagt Resolve über das In/Out? Legt einen Render-Auftrag an
  // und löscht ihn gleich wieder – gerendert wird nichts.
  handle('klappe:diagnose:bereich', async (optionen) =>
    resolveBridge.bereichsDiagnose(optionen || {}),
  );

  handle('klappe:renders:status', async () => ({
    ...renders.status(),
    ordner: upload.renderDir(),
    maxAlterStunden: renders.MAX_ALTER_STUNDEN,
  }));

  handle('klappe:renders:cleanup', async (alles) => renders.aufraeumen({ alles: Boolean(alles) }));

  /* --------------------------------------------------------------- Sidecar */

  handle('klappe:mapping:get', async (timelineId) => mapping.get(timelineId));
  handle('klappe:mapping:put', async (timelineId, entry) => mapping.put(timelineId, entry));
  handle('klappe:mapping:remove', async (timelineId) => mapping.remove(timelineId));

  /* ----------------------------------------------------------- Kommentare */

  handle('klappe:comments:list', async (versionId) => {
    const list = await comments.list(versionId);
    return { comments: list, counts: comments.counts(list) };
  });

  handle('klappe:comments:reply', async (versionId, parentId, body) =>
    comments.reply(versionId, parentId, body),
  );

  handle('klappe:comments:create', async (versionId, body, frame) =>
    comments.create(versionId, body, frame),
  );

  handle('klappe:comments:resolve', async (commentId, resolved) =>
    comments.setResolved(commentId, resolved),
  );

  /* --------------------------------------------------------------- Marker */

  handle('klappe:markers:sync', async (versionId) => {
    const settings = config.read();
    const context = await resolveBridge.context();
    if (!context.ok) throw new Error(context.reason);

    const entry = mapping.get(context.timelineId);
    const list = await comments.list(versionId);

    return markers.sync(list, {
      versionId,
      renderIn: mapping.renderIn(entry),
      colorOpen: settings.markerColor,
      colorResolved: settings.markerColorResolved,
      markGeneral: settings.markGeneralComments,
    });
  });

  handle('klappe:markers:clear', async (alsoByColor) => {
    const settings = config.read();
    return markers.clear({
      alsoByColor: alsoByColor === undefined ? true : Boolean(alsoByColor),
      colorOpen: settings.markerColor,
      colorResolved: settings.markerColorResolved,
    });
  });

  /* ------------------------------------------------------------- Overlays */

  handle('klappe:overlays:sync', async (versionId) => {
    const context = await resolveBridge.context();
    if (!context.ok) throw new Error(context.reason);

    const entry = mapping.get(context.timelineId);
    const [list, version] = await Promise.all([
      comments.list(versionId),
      api.get(`/v1/versions/${versionId}`),
    ]);

    return overlays.sync(list, {
      versionId,
      version,
      renderIn: mapping.renderIn(entry),
      projectName: entry?.projectName || context.projectName,
    });
  });

  handle('klappe:overlays:clear', async (removeFiles) =>
    overlays.clear({ removeFiles: Boolean(removeFiles) }),
  );

  handle('klappe:overlays:visible', async (visible) => overlays.setVisible(Boolean(visible)));

  /* ---------------------------------------------- Alles wieder herunternehmen */

  handle('klappe:cleanupAll', async () => {
    const settings = config.read();
    const overlayResult = await overlays.clear({ removeFiles: false });
    const markerResult = await markers.clear({
      alsoByColor: true,
      colorOpen: settings.markerColor,
      colorResolved: settings.markerColorResolved,
    });
    return { overlays: overlayResult, markers: markerResult };
  });
}

/* ------------------------------------------------------------ Lebenszyklus */

app.whenReady().then(() => {
  // Beim Start läuft nichts von uns – ein Vermerk „wird gerade benutzt" kann
  // also nur von einem Absturz stammen. Ohne das Entsperren wäre die Datei
  // für immer vor dem Aufräumen geschützt.
  renders.entsperren();

  // Die Sprache vor dem ersten Fenster festlegen: Ein Fehler beim Start soll
  // nicht auf Deutsch aufblitzen und dann umspringen.
  void spracheBestimmen();

  registerHandlers();
  createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', async () => {
  await resolveBridge.cleanup();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
