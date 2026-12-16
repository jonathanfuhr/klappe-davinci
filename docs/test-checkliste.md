# Test-Checkliste

Was sich ohne laufendes Resolve und ohne Server prüfen lässt, steht in
`npm test`. Alles andere steht hier – zum Durchgehen bei der Validierung auf
macOS und später auf Windows.

Grundregel für alle Durchgänge: **gegen ein Testprojekt arbeiten, nicht gegen
eine laufende Produktion.** Ein Ersetzen löscht Kommentare.

---

## Phase 0 – Grundgerüst

- [ ] `./install.sh` läuft ohne Fehler durch und meldet, welches
      `WorkflowIntegration.node` es genommen hat
- [ ] `./tools/installer-bauen.sh` baut `dist/klappe-installer.sh` **und** legt
      ihn im Tauschordner ab (`_IT/klappe-davinci-installer.sh`)
- [ ] Der Werteblock der dort liegenden Datei ist danach **unverändert** –
      Serveradresse, Ablagepfade, vorgewähltes Preset, Tastenkürzel
- [ ] Die abgelegte Datei trägt die Marken `>>> KLAPPE-WERTE >>>`
- [ ] Zweiter Lauf: Werte bleiben, der Hinweis auf die fehlenden Marken kommt
      nicht mehr
- [ ] `KLAPPE_WERTE_AUS=-` baut mit den Werkseinstellungen aus dem Repo
- [ ] `KLAPPE_INSTALLER_ZIEL=""` baut, ohne irgendwo abzulegen
- [ ] Nicht gemountetes Laufwerk → Bau läuft durch, Meldung statt Fehler
- [ ] Die Nutzlast der abgelegten Datei lässt sich auspacken und stimmt mit
      `src/` überein
- [ ] Die Nutzlast enthält **nur** die Positivliste (main.js, manifest.xml,
      package.json, README.md, LICENSE, src) – kein `dist`, kein `tools`
- [ ] `./install.sh` aus dem Repo installiert dieselbe Positivliste; `dist` und
      `tools` landen **nicht** im Plugin-Ordner (und verschwinden dort, wenn
      eine ältere Fassung sie hinterlassen hat)
- [ ] `./klappe-davinci-installer.sh --werte` nennt Server, Preset, Pfade,
      Tastenkürzel – und warnt, wenn eigene Einstellungen zurückgesetzt werden

## Die .app zum Doppelklicken

- [ ] `tools/installer-bauen.sh` baut `dist/Klappe-Panel installieren.app` mit
- [ ] Die App liegt im Tauschordner neben der `.sh`
- [ ] `codesign --verify --deep` prüft bei der abgelegten App durch
- [ ] Doppelklick zeigt **erst** einen Dialog mit Server, Preset und Pfaden –
      „Abbrechen" installiert nichts
- [ ] Ist der Plugin-Ordner beschreibbar, kommt **keine** Passwortfrage
- [ ] Ist er es nicht, kommt der macOS-Dialog (nicht ein hängendes `sudo`)
- [ ] `vorgaben.json` landet im Benutzerordner des angemeldeten Menschen, nicht
      in `/var/root`
- [ ] Das Tastenkürzel steht in **seinen** Resolve-Einstellungen
- [ ] Am Ende eine Meldung mit der vollständigen Ausgabe
- [ ] Nach dem Resolve-Neustart ist das Panel da
- [ ] An einem Schnittplatz, der das Repo nicht hat, läuft die App genauso
- [ ] Der gebaute Installer läuft auf einem Rechner **ohne** das Repo durch und
      meldet als Quelle „mitgeliefert"
- [ ] Werteblock im gebauten Installer ändern, speichern, ausführen → die Werte
      stehen in `~/.klappe-davinci/vorgaben.json`, die Nutzlast ist noch heil
- [ ] Eine Serveradresse ohne `https://` im Werteblock funktioniert trotzdem
- [ ] Nach dem Resolve-Neustart steht **Workspace → Workflow Integrations →
      Klappe** im Menü
- [ ] Das Panel öffnet sich und zeigt oben Projekt- und Timeline-Namen
- [ ] Ohne offenes Projekt steht dort „In Resolve ist kein Projekt geöffnet."
      statt einer Fehlermeldung
- [ ] Ohne aktive Timeline steht „In Resolve ist keine Timeline aktiv."
- [ ] Serveradresse lässt sich speichern und steht nach dem Neustart noch da
- [ ] Eine falsche Adresse ergibt eine verständliche Meldung („… ist nicht
      auffindbar"), keinen Absturz

## Phase 1 – Gerätekopplung

- [ ] **Verbinden** zeigt einen Benutzercode und öffnet den Browser
- [ ] Nach dem Bestätigen im Browser meldet das Panel „Verbunden als …"
- [ ] Der Kontoname steht oben rechts
- [ ] Nach einem Resolve-Neustart ist die Verbindung noch da (Token im
      Schlüsselbund)
- [ ] **Abbrechen** während der Kopplung beendet das Nachfragen
- [ ] Kopplung zehn Minuten liegen lassen → „Die Kopplung ist abgelaufen"
- [ ] Gerät in Klappe trennen (*Mein Konto → Verbundene Geräte*) → die nächste
      Aktion im Panel meldet „Der Zugang gilt nicht mehr … Bitte neu koppeln."
- [ ] Externen API-Zugriff serverseitig abschalten → Meldung nennt den
      Administrator und schickt **nicht** in eine Kopplungsschleife
- [ ] **Verbindung trennen** löscht den Token und entfernt das Gerät auch in
      Klappe

## Phase 2 – Upload

- [ ] Die Preset-Liste enthält System- **und** eigene Presets
- [ ] Die Einstellungen trennen **Eigene Presets** (ohne Haken, immer dabei) von
      den **mitgelieferten** (mit Haken)
- [ ] Die mitgelieferten sind als solche erkannt – auch die mit Bindestrich
      („YouTube - 1080p", „IMF - Netflix", „VR 180/360 - Meta Quest VR",
      „HyperDeck", „Presentations", „Tencent - MP4")
- [ ] Ab Werk (frische Installation) stehen im Upload-Dialog **nur die eigenen**
- [ ] Ein eigenes Preset abhaken ist gar nicht möglich – es steht im
      Upload-Dialog auch dann, wenn kein mitgeliefertes angehakt ist
- [ ] „Alle" / „Keine" / einzelne Haken wirken und überstehen einen Neustart
- [ ] Ein neu in Resolve angelegtes eigenes Preset taucht nach „Aus Resolve neu
      einlesen" auf und ist sofort im Upload-Dialog
- [ ] **Vorgewählt im Upload-Dialog**: gesetztes Preset ist beim Öffnen gewählt;
      leer nimmt das erste
- [ ] Ein vorgewähltes Preset, das es nicht mehr gibt, steht mit dem Zusatz
      „(nicht in der Liste)" da statt still zu verschwinden
- [ ] Eine vorhandene Preset-Auswahl aus einer älteren Fassung des Plugins geht
      beim Update **nicht** verloren (wird zu Modus „auswahl")
- [ ] Vorgaben aus dem Installer greifen an einem Schnittplatz **ohne**
      `config.json`; mit vorhandener `config.json` gewinnt diese
- [ ] `EIGENE_EINSTELLUNGEN_ZURUECKSETZEN="ja"` setzt zurück, der Zugang bleibt
- [ ] Upload einer kurzen Timeline in ein Testvideo läuft durch, Fortschritt
      zählt hoch
- [ ] **Im Browser öffnen** landet auf genau dieser Fassung
- [ ] Mit gesetztem In/Out wird **nur der Bereich** ausgespielt; die Zuordnung
      merkt sich den Render-Anfang
- [ ] Der Kopf des Panels zeigt „In/Out gesetzt (von–bis)" – steht dort
      „ganze Timeline (Resolve nennt kein In/Out)", kennt diese Resolve-Fassung
      `GetMarkInOut()` nicht und ein Bereichsexport ist nicht möglich
- [ ] Vor dem Rendern steht die Bereichsmeldung in der Statuszeile, im Ergebnis
      danach „Ausgespielt wurde der Bereich …"
- [ ] Auch bei einer Timeline ab **01:00:00:00** stimmt der Bereich (das war
      der Fehler: eine Stunde Versatz, den Resolve stillschweigend verwarf)
- [ ] Lässt sich der Bereich gar nicht setzen, bricht der Lauf **vor** dem
      Rendern ab – statt heimlich die ganze Timeline hochzuladen
- [ ] *Einstellungen → Diagnose → In/Out-Bereich prüfen* liefert einen Bericht:
      `GetMarkInOut()` wörtlich, die Felder eines Render-Auftrags, je Versuch
      „gesetzt" gegen „Auftrag meldet", dazu eine Deutung
- [ ] Die **Nullmessung** („nur Preset") zeigt, was das Preset allein tut –
      meldet sie die ganze Timeline, trägt das Preset „Entire Timeline"
- [ ] Der Bericht nennt je Paar aus Zählweise und Art („gemeldet / zusammen",
      „relativ / erst Schalter", …), was gesetzt und was gemeldet wurde
- [ ] Das Render-Preset ist hinterher **unverändert** – weder die Diagnose noch
      der Export schreiben hinein
- [ ] Ohne gesetztes In/Out nennt die Statuszeile vor dem Rendern den Grund
      („kein In/Out gesetzt" bzw. „diese Resolve-Fassung nennt keins")
- [ ] **Bericht kopieren** legt den Text in die Zwischenablage
- [ ] Die Diagnose hinterlässt **keinen** Auftrag in der Render-Warteschlange

## Aktualisieren

- [ ] **Aktualisieren** lädt das Panel neu (wie Cmd+R): Projekt, Timeline,
      Projektliste, Fassungen und Kommentare stehen frisch da
- [ ] Während eines Uploads wird **nicht** neu geladen – stattdessen die
      Meldung und ein einfaches Neu-Abfragen

## Stapel

- [ ] Der Reiter **Stapel** listet alle Timelines des Resolve-Projekts; die
      aktive ist vorangehakt
- [ ] Je Zeile steht der Bereich, der ausgespielt würde (In/Out oder ganze
      Timeline mit Frame-Anzahl)
- [ ] **Alle** / **Keine** wirken
- [ ] Eine schon zugeordnete Timeline zeigt von selbst auf ihr Video
- [ ] „neues Video" zeigt ein Namensfeld mit dem Timeline-Namen als Vorschlag;
      ein **geänderter** Name wird auch so angelegt
- [ ] Ein leeres Namensfeld bei „neues Video" → Meldung statt Start
- [ ] Die Namensfelder sind nur bei „neues Video" zu sehen
- [ ] **Fassungsnummer** leer → Klappe zählt weiter; eingetragen → genau die
      Nummer, auch im Dateinamen
- [ ] Nachkommastellen (`2.5`) gehen durch und stehen als `v2-5` im Dateinamen
- [ ] Eine schon vergebene Nummer lässt **nur diese Zeile** scheitern, mit der
      Meldung „Nummer ist schon vergeben" – der Stapel läuft weiter
- [ ] Name und Nummer überleben einen Wechsel des Klappe-Projekts (die Zeilen
      werden neu gezeichnet, die Eingaben bleiben)
- [ ] Ein Wechsel des Klappe-Projekts baut die Videoauswahl aller Zeilen neu
- [ ] Ohne Auswahl, ohne Preset oder ohne Projekt gibt es eine Meldung statt
      eines Starts
- [ ] Beide Haken (Upload und Ablage) aus → Meldung statt Start
- [ ] Der Fortschritt nennt „Timeline 3 von 7" samt Namen
- [ ] **Eine scheiternde Timeline hält den Stapel nicht auf** – am Ende steht
      je Zeile ✓ oder ✗ mit Grund
- [ ] Die Fassungsnummern stimmen, auch wenn der Stapel Stunden läuft
- [ ] **Abbrechen** hält nach der laufenden Timeline an
- [ ] Nach dem Stapel ist wieder die Timeline aktiv, die es vorher war
- [ ] Während eines Stapels lässt sich kein Einzel-Upload starten
- [ ] Ein Stapel mit zehn Timelines läuft durch, ohne dass der Zwischenordner
      volläuft (jede Datei verschwindet nach ihrem Upload)
- [ ] „Immer die ganze Timeline" ignoriert ein gesetztes In/Out
- [ ] **Neues Video anlegen** funktioniert und wird gleich zum Ziel
- [ ] Die Projekte stehen als `2601_Kunde_Kampagne` in der Liste – im
      Upload-Dialog **und** beim Zuordnen
- [ ] Ein Projekt ohne Nummer heißt `Kunde_Kampagne`, ohne führenden Trenner
- [ ] Die Nummer kommt aus dem benutzerdefinierten Feld; heißt es anders,
      trägt man den Namen in den Einstellungen ein und die Nummer erscheint
- [ ] Ohne passendes Feld greift die Ziffernfolge am Namensanfang – und steht
      danach **nicht** zweimal da
- [ ] Ein geändertes Format in den Einstellungen wirkt sofort, ohne Neustart
- [ ] Die Liste ist nach der Zeile sortiert: Nummern aufsteigend, danach die
      Projekte ohne Nummer nach Kundennamen
- [ ] `999` steht vor `2601` (als Zahl, nicht als Zeichenkette)
- [ ] Ein Kunde mit Umlaut steht an der erwarteten Stelle, nicht am Ende
- [ ] Archivierte Projekte stehen **nicht** in der Liste
- [ ] Ein archiviertes Projekt, auf das die offene Timeline zeigt, steht
      trotzdem da – die Auswahl fällt nicht stillschweigend auf ein anderes
- [ ] `PROJEKTLISTE_FORMAT` und `PROJEKTNUMMER_FELD` aus dem Installer greifen
      an einem Schnittplatz ohne `config.json`
- [ ] **Neues Projekt anlegen** funktioniert; die Videoauswahl steht dabei fest
      auf „neu", und beides entsteht in einem Durchgang
- [ ] Der eingetragene **Kunde** taucht im Download-Dateinamen der Fassung auf
- [ ] Neues Projekt ohne Namen → Meldung statt Start
- [ ] Nach dem Anlegen steht das neue Projekt beim nächsten Öffnen des
      Upload-Reiters in der Liste
- [ ] Beim **Zuordnen** (Kommentare-Reiter) gibt es **kein** „Neues Projekt" –
      dort wird eine vorhandene Fassung verknüpft
- [ ] **Fassung ersetzen** fragt vorher nach und behält die Nummer
- [ ] Belegte Nummer ohne Ersetzen → verständliche Meldung statt `409`
- [ ] Netzwerk mitten im Upload trennen (WLAN aus) → nach dem Wiederverbinden
      geht es an derselben Stelle weiter, nicht von vorn
- [ ] Der Fortschritt zählt auch dann hoch, wenn Blöcke abreißen und wieder
      aufgesetzt werden – er bleibt **nicht** auf 0 % stehen
- [ ] Ein Master über 100 MB läuft durch, ohne nach fünf abgerissenen Blöcken
      aufzugeben (der Zähler wird zurückgesetzt, sobald Bytes ankamen)
- [ ] Bei einem Proxy mit Rumpfgrenze (Cloudflare-Tunnel) kommen die Blöcke an;
      im Zweifel `uploadChunkMB` kleiner stellen
- [ ] **Abbrechen** hält an (ein neuer Anlauf beginnt eine neue Sitzung, muss
      aber nicht noch einmal rendern)
- [ ] Mit `internalMode: immer` (Vorgabe) gibt es **keinen Haken**, sondern den
      Hinweis, dass intern hochgeladen wird
- [ ] Der Erfolgsdialog zeigt bei einer internen Fassung die Warnung „der Kunde
      sieht sie noch nicht" **neben** dem Link
- [ ] **Link kopieren** legt die Adresse in die Zwischenablage; der Knopf meldet
      kurz „Kopiert", die Statuszeile nennt bei einer internen Fassung den
      Vorbehalt („die Kollegen sehen sie, der Kunde noch nicht")
- [ ] Die kopierte Adresse im Browser einfügen → landet auf genau dieser Fassung
- [ ] Im Panel gibt es **nirgends** einen Freigeben-Knopf – freigegeben wird in
      Klappe, nachdem jemand den Film angesehen hat
- [ ] Mit `internalMode: wahl` erscheint der Haken, vorbelegt nach
      `internalByDefault` des Servers
- [ ] Interne Runde im Server abschalten → weder Haken noch interne Fassung,
      der Hinweis nennt den Grund
- [ ] Mit einem Gast-Token ist der Haken nicht da
- [ ] **Nach der Installation Resolve neu starten**, nicht nur das Panel
      schließen und wieder öffnen – sonst läuft die neue Oberfläche vor altem
      Verhalten. In den Einstellungen steht ganz unten, welcher Stand läuft
- [ ] Der Master heißt schon im Zwischenordner wie der Download
      (`260805_Kunde_Kampagne_Teaser_v3_1080p25.mov`) – **nicht** nach der
      Timeline
- [ ] Online steht unter der Fassung derselbe Name wie an der lokalen Datei
- [ ] Die Nummer im Aufklappmenü („Neue Fassung (v3)") ist die, die im
      Dateinamen landet
- [ ] Stimmt der Auflösungsteil nicht (Preset skaliert), steht der Unterschied
      als Hinweis im Ergebnis – nicht still daneben
- [ ] Zwei Läufe am selben Tag mit denselben Angaben kommen sich nicht ins
      Gehege (eigener Unterordner je Lauf); in der Ablage bekommt der zweite
      ein `-2`
- [ ] **Nach Klappe hochladen** abgehakt → es wird nur gerendert und abgelegt;
      in Klappe entsteht nichts, die Timeline bleibt unzugeordnet
- [ ] Ohne Upload verschwinden interne Runde und KI-Kennzeichnung aus dem
      Dialog, der Knopf heißt „Rendern und ablegen"
- [ ] Beide Haken aus → Meldung statt Start
- [ ] **Endfassung** angehakt → die Fassung trägt den Haken in Klappe, und der
      Download-Dateiname hat **kein** `_Vorschau`
- [ ] Greift der Haken nicht, steht das als Warnung im Ergebnis (nicht still
      übergangen)
- [ ] Ohne den Haken steht `_Vorschau` im Dateinamen – schon im Zwischenordner,
      also in beiden Kopien
- [ ] **KI-Inhalte kennzeichnen** erscheint nur, wenn die Kennzeichnung im
      Workspace eingeschaltet ist; die Arten stehen zur Auswahl
- [ ] Ein Video, das die Kennzeichnung schon trägt, zeigt sie beim Öffnen des
      Dialogs bereits angehakt – samt der gewählten Arten
- [ ] Ohne Änderung daran wird beim Upload **nichts** geschrieben: Die
      Kennzeichnung eines Videos verschwindet nicht durch eine neue Fassung
- [ ] Video im Dialog wechseln → die Haken folgen dem jeweiligen Video
- [ ] Nach dem Upload trägt das **Video** (nicht nur die Fassung) den Haken und
      die gewählten Arten
- [ ] Scheitert einer der beiden Nachträge, gilt der Upload trotzdem als
      gelungen und die Warnung steht im Ergebnis
- [ ] Nach dem Upload verschwindet das Formular, das Ergebnis steht mittig im
      Fenster – ohne Scrollen
- [ ] Der Fortschrittsbalken steht am Ende auf 100 %, nicht auf dem letzten
      Verarbeitungsstand
- [ ] **Neuen Rendervorgang starten** bringt das Formular zurück, mit leerem
      Fortschritt
- [ ] Der Zwischen-Master ist nach dem Upload aus dem Renderordner verschwunden

### Zusätzlich lokal ablegen

- [ ] Haken aus → keine Kopie, alles wie bisher
- [ ] Haken an ohne Ordner → Meldung statt Start
- [ ] Haken an mit Ordner: Die Kopie läuft **gleichzeitig** mit dem Upload
      (zweite Zeile unter dem Fortschrittsbalken zählt mit)
- [ ] Nach dem Upload liegt die Datei dort unter **genau dem Namen, unter dem
      der Kunde sie herunterlädt** (`JJMMTT_Kunde_Projekt_Video_vN_1080p25.mov`),
      nicht unter dem Zwischennamen
- [ ] Mit Endfassungs-Haken fehlt das `_Vorschau` in der Zweitablage, ohne
      Haken steht es drin – **unabhängig davon**, ob der Nachtrag in Klappe
      durchkam (im Zweifel: Server währenddessen abschalten)
- [ ] Das Datum im Namen ist der Tag des Ausspielens, in beiden Namen dasselbe
- [ ] Zielordner mit gleichnamiger Datei → die Kopie bekommt `-2`, das
      vorhandene bleibt unangetastet
- [ ] Upload mittendrin abbrechen → im Zielordner liegt **kein** Bruchstück
- [ ] Netzlaufwerk nicht gemountet → der Upload läuft trotzdem durch, die
      gescheiterte Kopie steht als Warnung im Ergebnis
- [ ] Vorgabe aus den Einstellungen belegt den Haken vor; eine Änderung im
      Upload-Dialog wandert **nicht** in die Einstellungen zurück

### Zwischenordner und Abbrüche

- [ ] Render in Resolve abbrechen → das Fragment ist **sofort** weg
- [ ] Upload abbrechen → die gerenderte Datei **bleibt** liegen und steht in den
      Einstellungen unter *Zwischenordner*
- [ ] Zweiter Upload danach: Die alte Datei wird erst nach 24 Stunden
      weggeräumt, vorher stört sie nicht
- [ ] **Reste löschen** in den Einstellungen räumt sofort auf und nennt den
      freigewordenen Platz
- [ ] Während eines laufenden Uploads „Reste löschen" drücken → die Datei, die
      gerade übertragen wird, bleibt unangetastet
- [ ] **Panel während eines Uploads schließen** → Rückfrage erscheint;
      „Weiter hochladen" schließt nicht, „Abbrechen und schließen" beendet
      sauber (Overlay-Spur ist danach wieder sichtbar)
- [ ] Resolve während eines Uploads hart beenden → beim nächsten Start steht
      die Datei in den Einstellungen und lässt sich löschen

## Phase 3 – Marker

- [ ] **Marker setzen** legt für jeden kommentierten Frame genau einen Marker an
- [ ] Der Marker sitzt **frame-genau** – Playhead auf den Marker, Timecode mit
      der Anzeige in Klappe vergleichen
- [ ] Mehrere Kommentare auf demselben Frame landen in einem Marker, Antworten
      mit `↳` eingerückt
- [ ] Erledigte Kommentare sind Rose, offene Pink; gemischte Frames Pink
- [ ] Allgemeine Kommentare sitzen auf dem ersten Bild mit dem Vermerk
      „(Allgemein)"; abgeschaltet erscheinen sie gar nicht
- [ ] Zweiter Durchlauf ohne Änderungen: alles „unverändert", nichts flackert
- [ ] Kommentar in Klappe ändern → Marker wird ersetzt
- [ ] Kommentar in Klappe löschen → Marker verschwindet
- [ ] Nur ein In/Out-Bereich ausgespielt: Marker liegen um den Render-Anfang
      verschoben richtig
- [ ] Timeline kürzen, dann synchronisieren → Meldung „hinter dem Timeline-Ende"
      statt eines stillen Verlusts
- [ ] **Aufräumen entfernt die Marker wirklich** – die Meldung nennt sonst,
      wie viele gefunden und wie viele erkannt wurden
- [ ] Gibt diese Resolve-Fassung die Kennung nicht zurück, greift der Rückfall
      über die Farbe und sagt das auch
- [ ] Projekt auf einem zweiten Rechner öffnen → **Aufräumen** entfernt auch
      die Marker des ersten Rechners
- [ ] Eigene Schnittnotizen (fremde Marker) bleiben unangetastet

## Phase 4 – Zeichnungen

- [ ] **Zeichnungen einfügen** legt die Spur `KLAPPE` ganz oben an
- [ ] Die Zeichnung liegt deckungsgleich über dem Bild, wie im Browser
- [ ] Die Spur ist danach **gesperrt, aber sichtbar**
- [ ] Standdauer ist **ein Frame** (nicht die volle Standbild-Länge von 5 s);
      in den Einstellungen änderbar, geänderter Wert wirkt beim nächsten Lauf
- [ ] **Zeichnungen ausblenden** schaltet die Spur ab, der Knopf heißt danach
      „Zeichnungen einblenden"
- [ ] **Rendern und hochladen** blendet die Spur vorher selbst aus: Im
      ausgespielten Master ist **keine** Zeichnung zu sehen
- [ ] Nach dem Upload ist die Spur wieder sichtbar – auch nach einem Abbruch
- [ ] Zweiter Durchlauf überträgt nichts noch einmal (ETag) und lässt keine
      Dubletten zurück
- [ ] PNG-Datei am Ablageort löschen → wird beim nächsten Durchlauf neu geholt
- [ ] Server abschalten und PNG löschen → die Zeichnung wird **lokal**
      gezeichnet und sieht gleich aus
- [ ] Fremden Clip auf die `KLAPPE`-Spur legen → **Aufräumen** entfernt nur
      unsere Clips, die Spur bleibt stehen
- [ ] Ohne fremdes Material verschwindet die Spur beim Aufräumen ganz, der Bin
      „Klappe" ebenfalls

## Zuordnung von Hand

- [ ] *Kommentare → Fassung zuordnen* öffnet die Auswahl **ohne** in den
      Upload-Dialog zu wechseln
- [ ] Projekt → Video → Fassung durchklicken, übernehmen: Die Kommentare dieser
      Fassung stehen danach in der Liste
- [ ] Eine von Hand exportierte und im Browser hochgeladene Fassung lässt sich
      so verknüpfen
- [ ] Render-Anfang ≠ 0 eintragen → Marker und Playhead-Sprung sitzen um genau
      diesen Betrag verschoben richtig
- [ ] **In/Out übernehmen** trägt den Mark-In der Timeline ein
- [ ] **Ändern** zeigt die bestehende Zuordnung vorausgewählt
- [ ] **Zuordnung lösen** entfernt sie; die Kommentarliste ist danach leer

## Phase 5 – Kommentar-Panel

- [ ] Die Liste zeigt Autor, Timecode, Text, Antworten und Erledigt-Status
- [ ] Filter „offene/alle" wirkt
- [ ] Klick auf den Timecode setzt den Playhead **frame-genau** (auch mit
      Render-Offset und bei Drop-Frame-Material)
- [ ] Eine Antwort aus dem Panel steht in der Web-App im richtigen Thread und
      unter dem richtigen Namen
- [ ] **Erledigt** und **Wieder öffnen** wirken auf beiden Seiten
- [ ] **Neu laden** holt Änderungen aus dem Browser

## Agenturkonto

Gegen eine Instanz ab Klappe 1.12, mit einem Agenturkonto für einen Testkunden
(etwa „Beispiel GmbH"), auf dem Mac mit Resolve Studio. Die Rechtelogik selbst
ist in `test/rechte.test.js` geprüft; hier geht es darum, was davon im Panel
ankommt.

- [ ] Als Server die Adresse eintragen, unter der die Agentur Klappe erreicht
      (auch eine eigene Domain), mit dem Agenturkonto unter `/geraet` koppeln
- [ ] Oben rechts steht „Name · **Agentur**", der Hinweis darüber nennt den
      Kunden („Agentur für Beispiel GmbH")
- [ ] Die Projektliste (Upload, Stapel, Zuordnen) zeigt **genau** die Projekte
      dieses Kunden – keins mehr, keins weniger
- [ ] Im Upload-Dialog gibt es **kein** „Neues Projekt anlegen"
- [ ] „Neues Video anlegen" ist da und legt das Video im Kundenprojekt an;
      im Stapel ebenso „neues Video"
- [ ] Upload einer kurzen Timeline läuft durch, **intern** nach den Vorgaben
      des Hauses (Hinweis bzw. Haken wie beim Team)
- [ ] Endfassungs-Haken ist da und greift: Die Fassung trägt ihn in Klappe,
      der Dateiname hat kein `_Vorschau`
- [ ] KI-Kennzeichnung erscheint (wenn im Workspace an) und landet am Video
- [ ] In der Statuszeile steht **keine** Fehlermeldung zu
      `/v1/settings/fassungen` oder `/v1/ai-kinds`
- [ ] Kommentare holen, Marker setzen, antworten – wie beim Team
- [ ] Danach mit einem **Teamkonto** neu koppeln → „Team", alle Projekte,
      „Neues Projekt anlegen" wieder da, ohne Neustart von Resolve

### Gast und ältere Server

- [ ] Mit einem einfachen Gast (ab 1.12): Kopf zeigt „Gast"; was der Server
      ihm nicht zugesteht, fehlt im Dialog – kein „Neues Projekt", ohne
      Hochladerecht steht „Nach Klappe hochladen" aus und ausgegraut, mit
      Hinweis; rendern und lokal ablegen geht trotzdem
- [ ] Ohne Hochladerecht ist der Endfassungs-Haken da (nur Dateiname)
- [ ] Ohne das Recht auf die Vorgaben sagt der Dialog „Dieses Konto lädt ohne
      interne Runde hoch …" – nicht „Diese Instanz fährt keine interne Runde"
- [ ] Gegen eine Instanz **vor** 1.12 mit Teamkonto: alles wie bisher, nichts
      fehlt
- [ ] Gegen eine Instanz vor 1.12 mit Gastkonto: kein „Neues Projekt", kein
      Endfassungs-Haken beim Hochladen, keine KI-Kennzeichnung; Hochladen
      und „Neues Video" bleiben (der Server entscheidet je Projekt)
- [ ] Verbindung kurz stören (WLAN aus), *Aktualisieren* → Kopf „Verbindung
      gestört", aber die Haken im Upload-Dialog bleiben, wie sie waren – eine
      Störung nimmt keine Rechte weg

## Sprache

- [ ] Ohne Kopplung und mit englischem System ist das Panel **englisch**
- [ ] Mit deutschem System, aber ohne Kopplung, ist es deutsch
      (Systemsprache schlägt den Rückfall)
- [ ] Nach der Kopplung folgt es der Sprache des Klappe-Kontos – im Konto
      umstellen, im Panel *Aktualisieren*, Sprache springt um
- [ ] Ohne eigene Wahl im Konto gilt die Vorgabe der Instanz
- [ ] Die Auswahl *Deutsch* / *English* in den Einstellungen überstimmt alles
      und wirkt sofort, ohne Neustart
- [ ] Unter der Auswahl steht, **woher** die Sprache gerade kommt
- [ ] Umschalten und zurück: Es bleiben keine halb übersetzten Stellen stehen
      (das feste HTML wird gegen das Original übersetzt, nicht gegen den schon
      übersetzten Text)
- [ ] Datum und Uhrzeit an den Kommentaren folgen der Sprache
- [ ] Fehlermeldungen vom Server kommen in der Sprache des Kontos – die
      übersetzt das Plugin nicht noch einmal

## Phase 6 – Feinschliff

- [ ] Alle Fehlermeldungen sind deutsch und sagen, was zu tun ist
- [ ] `401` und `403` sind unterscheidbar formuliert
- [ ] Der Token taucht in keiner Ausgabe auf
- [ ] Nach einem Resolve-Update: `./install.sh` erneut, Panel läuft weiter

---

## Windows (später)

- [ ] `install.ps1` als Administrator kopiert nach
      `%PROGRAMDATA%\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\`
- [ ] Das Panel erscheint im Menü und öffnet sich
- [ ] Der Token liegt über DPAPI verschlüsselt
- [ ] Pfade mit Rückstrichen und Laufwerksbuchstaben funktionieren (Ablage der
      Zeichnungen auf einem Netzlaufwerk)
- [ ] Rendern, Hochladen, Marker, Overlays je einmal durch
