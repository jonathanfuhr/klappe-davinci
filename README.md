# Klappe für DaVinci Resolve

Ein Workflow-Integration-Panel, das drei Wege zwischen Schnittplatz und
[Klappe](https://github.com/jonathanfuhr/klappe) öffnet:

1. **Ausspielen und hochladen** – Resolve rendert einmal, das Panel lädt den
   Master als neue Fassung hoch (oder ersetzt eine vorhandene).
2. **Kommentare als Marker** – die Anmerkungen aus Klappe landen frame-genau in
   der Timeline, Zeichnungen zusätzlich als Overlay-Spur.
3. **Antworten aus Resolve** – die Kommentarliste im Panel schreibt direkt
   zurück, unter dem Namen des gekoppelten Kontos.

---

## Voraussetzungen

- **DaVinci Resolve Studio.** Workflow-Panels gibt es in der kostenlosen
  Fassung nicht – das ist eine Grenze von Resolve, keine Entscheidung dieses
  Plugins. Entwickelt und geprüft unter macOS mit Resolve 21; Windows ist
  vorbereitet, aber noch nicht validiert.
- **Eine Klappe-Instanz ab Version 1.3** mit eingeschaltetem externem Zugriff:
  *Einstellungen → API-Zugriff → Externen API-Zugriff erlauben*. Ab Werk steht
  der Schalter auf **aus**; solange er das tut, endet jede Anfrage mit `403`
  und auch das Verbinden schlägt fehl.
- **Ein Konto auf dieser Instanz.** Team, Agentur oder Gast – der Token trägt
  genau die Rechte dieses Kontos. Was das im Panel heißt, steht unter
  [Was das Konto darf](#was-das-konto-darf).

Für die Entwicklung zusätzlich Node ≥ 22 (nur für die Unit-Tests; das Panel
selbst läuft in dem Electron, das Resolve mitbringt).

---

## Installation

Oben in `install.sh` (bzw. `install.ps1`) steht ein Block, in den man vor dem
ersten Lauf einträgt, was an diesem Schnittplatz gelten soll – Serveradresse,
Ablagepfade, Renderordner, Umgang mit internen Fassungen, Preset-Auswahl und
vorgewähltes Preset. Alles darf leer bleiben; dann fragt das Panel danach.

Aus dem Repo heraus:

```bash
./install.sh
```

### Eine Datei für andere Rechner (macOS)

Für Schnittplätze, auf denen das Repo nichts zu suchen hat, gibt es einen
**selbsttragenden Installer**: eine einzige Datei mit dem Plugin als gepackter
Nutzlast dahinter.

```bash
./tools/installer-bauen.sh
```

Das Skript tut vier Dinge:

1. baut `dist/klappe-installer.sh`,
2. **übernimmt den Werteblock** aus der Datei, die am Ablageort schon liegt,
3. baut daraus `dist/Klappe-Panel installieren.app` – denselben Installer zum
   Doppelklicken,
4. legt beides im Tauschordner ab (`03_Tauschordner/_IT/`).

Auf dem Zielrechner also nur noch doppelklicken – die Werte des Hauses stehen
schon drin.

### Die .app zum Doppelklicken

Ein `.sh` auf einem Netzlaufwerk sind für Kollegen drei Hürden: Terminal
öffnen, Pfad hintippen, vielleicht noch `chmod +x`. Die App ist ein
Doppelklick, ein Dialog, fertig.

Darin steckt **genau derselbe** selbsttragende Installer – dieselbe Nutzlast,
derselbe Werteblock. Zwei Wege zum gleichen Ergebnis, nicht zwei Installer, die
auseinanderlaufen können; gebaut wird die App aus der `.sh`, und das Bauskript
prüft hinterher, dass beide dieselben Werte nennen.

Der Ablauf beim Kollegen:

1. Doppelklick.
2. **Ein Dialog zeigt, was installiert wird** – Server, vorgewähltes Preset,
   Ablagepfade, Tastenkürzel. Das ist der wichtigste Schritt: Ein Installer,
   der auf Doppelklick losläuft, ist einer, bei dem niemand merkt, dass er die
   falsche Datei erwischt hat. Setzt der Werteblock die eigenen Einstellungen
   zurück, steht auch das dort.
3. macOS fragt nach dem Administrator-Passwort – aber nur für den
   Plugin-Ordner unter `/Library`, und nur, wenn der nicht ohnehin
   beschreibbar ist.
4. Eine Meldung am Ende, mit der vollständigen Ausgabe zum Nachlesen.

> **Nur der Schreibzugriff auf `/Library` läuft erhöht**, nicht der ganze
> Installer. Liefe alles als `root`, landeten `vorgaben.json` und das
> Tastenkürzel in `/var/root` – also bei niemandem. Deshalb stellt das Skript
> erst unprivilegiert zusammen, was in den Plugin-Ordner gehört, und lässt
> genau diesen einen Block erhöht laufen: einmal fragen statt viermal, und die
> Anführungszeichen bleiben beherrschbar.
>
> Ohne Terminal kann `sudo` nicht nach dem Passwort fragen. Das Skript merkt
> das (kein TTY) und nimmt dann `osascript … with administrator privileges` –
> den Dialog, den macOS dafür mitbringt. Mit Terminal bleibt es bei `sudo`.

Die App ist **ad hoc unterschrieben**, nicht notarisiert. Über die Freigabe
kommt normalerweise kein Quarantäne-Merkmal mit (das Bauskript entfernt eins
vorsichtshalber), dann startet sie ohne Rückfrage. Landet sie doch einmal über
Download oder AirDrop auf einem Rechner, hilft Rechtsklick → **Öffnen**.

Was in der Datei steht, verrät sie auch ohne Installieren:

```bash
./klappe-davinci-installer.sh --werte
```

> **Warum der Werteblock übernommen wird.** Serveradresse, Ablagepfade und das
> vorgewählte Preset stehen oben in der Datei, und dort hat sie jemand
> eingetragen. Würde jeder Neubau mit den Werkseinstellungen aus dem Repo
> überschreiben, wäre jede neue Fassung des Plugins ein stilles Zurücksetzen –
> und das fiele erst auf, wenn ein Schnittplatz plötzlich keinen Server mehr
> findet.
>
> Erkannt wird der Block an zwei Marken (`>>> KLAPPE-WERTE >>>`). Eine Datei
> ohne diese Marken (aus einer älteren Fassung) wird über die beiden
> Überschriften gelesen; danach trägt sie die Marken selbst. Findet sich
> überhaupt kein Block, bricht der Bau ab, statt die Werte wegzuwerfen.

Beides lässt sich übersteuern:

| Variable | Wirkung |
| --- | --- |
| `KLAPPE_INSTALLER_ZIEL=/pfad/datei.sh` | anderer Ablageort; `""` = nicht ablegen |
| `KLAPPE_WERTE_AUS=/pfad/alt.sh` | Werteblock aus dieser Datei nehmen |
| `KLAPPE_WERTE_AUS=-` | Werteblock des Repos nehmen (Werkseinstellung) |

Ist das Netzlaufwerk nicht gemountet, wird trotzdem gebaut und gesagt, dass die
Kopie fehlt – ein fehlendes Laufwerk ist kein Baufehler.

> Die Nutzlast steht als Base64 hinter einer Trennlinie, nicht als rohe Bytes.
> Das kostet ein Drittel mehr Platz, hält die Datei aber reinen Text: So
> übersteht sie das Bearbeiten des Werteblocks in jedem Editor. Unterhalb der
> Zeile `__KLAPPE_NUTZLAST__` gehört nichts geändert.

Für Windows gibt es das noch nicht – dort braucht `install.ps1` weiterhin den
Ordner daneben, und sein Werteblock wird nicht übernommen.

### Vorgaben und eigene Einstellungen

Die Vorgaben landen in `~/.klappe-davinci/vorgaben.json`. Sie sind die
**untere** Schicht: Was jemand später im Panel einstellt (`config.json`)
gewinnt, der Installer überschreibt also nie eine getroffene Entscheidung. Wer
das doch will, setzt `EIGENE_EINSTELLUNGEN_ZURUECKSETZEN="ja"` – der
Zugangstoken bleibt davon unberührt.

Das Skript kopiert den Plugin-Ordner nach
`/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/de.klappe.davinci`
(dafür fragt es nach dem Administrator-Passwort) und holt `WorkflowIntegration.node`
aus der lokalen Resolve-Installation dazu.

Unter Windows in einer PowerShell **als Administrator**:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Danach Resolve neu starten: **Workspace → Workflow Integrations → Klappe**.

**Tastenkürzel:** *DaVinci Resolve → Keyboard Customization*, nach „Klappe"
suchen, Kürzel zuweisen (auf dem Mac ist Cmd+0 frei), *Save*. Das ist der
verlässliche Weg. `install.sh` kann alternativ über `TASTENKUERZEL="@0"` den
macOS-Weg (`NSUserKeyEquivalents`) eintragen – ob Resolves Qt-Menü darauf
hört, ist allerdings nicht garantiert, deshalb ist es ab Werk aus.

> **Nach dem Installieren Resolve neu starten.** Das Panel liest sein HTML beim
> Öffnen frisch von der Platte, der Hauptprozess lädt seinen Code aber nur beim
> **Start des Plugins**. Wer nur das Fenster schließt und wieder öffnet, kann
> deshalb eine neue Oberfläche vor altem Verhalten haben – ein Haken ist da,
> tut aber nichts. Welcher Stand läuft, steht ganz unten in den Einstellungen.

> **`WorkflowIntegration.node` ist an die Resolve-Version gebunden.**
> Das Modul liegt bewusst nicht im Repo, sondern wird beim Installieren aus
> `…/Developer/Workflow Integrations/Examples/SamplePlugin/` kopiert. Nach
> einem Resolve-Update `install.sh` einfach noch einmal laufen lassen –
> sonst kann das Panel Resolve unter Umständen nicht mehr erreichen.

---

## Verbinden

Kein Passwortfeld. Das Panel meldet eine **Gerätekopplung** an, zeigt einen
kurzen Code, und ein angemeldeter Mensch bestätigt ihn im Browser unter
`/geraet`. Erst dann entsteht der Token.

1. *Einstellungen* → Adresse der Instanz eintragen → **Verbinden**
2. Das Panel öffnet den Browser mit dem Code, dort bestätigen
3. Fertig – der Token übersteht einen Resolve-Neustart

Der Token liegt verschlüsselt im **Schlüsselbund** (macOS) bzw. über DPAPI
(Windows); wo das nicht geht, in einer Datei mit engen Rechten. Er steht nie in
der `config.json`, nie in einem Log, und der `Authorization`-Header wird in
Debug-Ausgaben nicht mitgeschrieben.

Trennen geht von beiden Seiten: im Panel unter *Verbindung trennen*, in Klappe
unter *Mein Konto → Verbundene Geräte*, oder workspace-weit durch den
Administrator.

### Was das Konto darf

Das Panel fragt nicht nach der Rolle, sondern nach den **Rechten**, die Klappe
ab 1.12 in `GET /v1/auth/me` mitschickt (`capabilities`). Oben rechts steht,
als was das Konto gekoppelt ist:

| Konto | Projekt anlegen | Video anlegen | Hochladen | Endfassung, KI-Kennzeichnung | Interne Runde |
|---|---|---|---|---|---|
| **Team** | ja | ja | ja | ja | nach den Vorgaben des Hauses |
| **Agentur** | – | ja | ja | ja | nach den Vorgaben des Hauses |
| **Gast** | – | meist – | meist – | – | – (sofort sichtbar) |

Ein **Agenturkonto** ist der Rolle nach ein Gast, arbeitet aber für einen
Kunden des Hauses und sieht alle seine Projekte – die Projektliste zeigt
genau diese, und *Neues Projekt anlegen* entfällt. Für wen die Agentur
arbeitet, steht im Hinweis über dem Kontonamen. Gekoppelt wird wie sonst auch:
als Server die Adresse eintragen, unter der die Agentur Klappe erreicht (das
darf eine eigene Domain sein), und mit dem **eigenen** Konto unter `/geraet`
bestätigen. Die Agentur braucht dafür DaVinci Resolve **Studio** auf dem Mac.

Was ein Konto nicht darf, bietet das Panel nicht an:

- **Kein Projekt anlegen** → „Neues Projekt anlegen" fehlt in der Auswahl.
- **Kein Video anlegen** → „Neues Video" fehlt im Upload-Dialog und im Stapel.
- **Nicht hochladen** → „Nach Klappe hochladen" steht aus und lässt sich nicht
  setzen; rendern und lokal ablegen geht weiter.
- **Keine Endfassung setzen** → der Endfassungs-Haken und die
  KI-Kennzeichnung verschwinden beim Hochladen. Ohne Upload bleibt der Haken,
  denn dann bestimmt er nur den Dateinamen.
- **Die Fassungsvorgaben nicht lesen** → `/v1/settings/fassungen` und
  `/v1/ai-kinds` werden gar nicht erst gefragt; hochgeladen wird ohne interne
  Runde, und der Dialog sagt das.

Die Rechte sind ein **Hinweis für die Oberfläche**. Geprüft wird im Server, je
Projekt – was das Panel trotzdem schickt, weist er ab.

> **Gegen einen älteren Server** (vor 1.12, ohne `capabilities`) leitet das
> Panel die Rechte aus der Rolle ab: Das Team darf alles, wie bisher. Ein Gast
> behält Video anlegen und Hochladen – das entscheidet ein solcher Server je
> Projekt –, aber Projekt anlegen, Endfassung und KI-Kennzeichnung entfallen,
> weil er sie jedem Gast abweist. Die Ableitung steht in `src/rechte.js`.

---

## Bedienung

### Hochladen

Preset wählen, Ziel wählen, **Rendern und hochladen**.

Resolve bringt drei Dutzend Presets mit („YouTube - 1080p", „IMF - Netflix",
„VR 180/360 - Meta Quest VR" …). Ab Werk stehen sie **nicht** im Dialog: Dort
sind nur die **eigenen** Presets, weil ein Haus mit seinen eigenen rendert. In
den Einstellungen lässt sich das jederzeit ändern – einzelne mitgelieferte
anhaken, alle oder keine. **Eigene Presets sind immer dabei**; wer sich eins
anlegt, will es benutzen, und der Kollege, der morgen eins anlegt, soll es
nicht erst freischalten müssen.

Welches Preset **vorgewählt** ist, steht ebenfalls in den Einstellungen (und im
Installer). Leer heißt: das erste der Liste.

> Erkannt werden die mitgelieferten an einer festen Namensliste in
> `src/presets.js`, und zwar **exakt** – kein Präfixvergleich. Ein eigenes
> Preset „YouTube - Hausformat" darf nicht als mitgeliefert gelten und damit
> aus dem Dialog fallen. Was eine neue Resolve-Fassung dazulegt, trägt man in
> `standardPresetsExtra` nach; bis dahin gilt es als eigenes und ist sichtbar –
> die harmlosere Richtung.

Resolve rendert in einen Zwischenordner, das Panel überträgt die Datei per tus
(blockweise, nach einem Verbindungsabbruch geht es an derselben Stelle weiter)
und wartet, bis Klappe sie verarbeitet hat.

> **Blockgröße.** Ab Werk 4 MB – dieselbe wie in der Web-App. Das ist kein
> Geschmack, sondern Erfahrung: Zwischen Schnittplatz und API sitzt oft ein
> Proxy (Cloudflare-Tunnel, Firewall), der den Rumpf **einer** Anfrage deckelt.
> Bei der ersten Erprobung schnitt er bei 10 MiB ab – 16-MB-Blöcke kamen nie
> an, die Verbindung riss mitten im Schreiben ab, und von außen sah es aus, als
> hinge der Upload. Wer keinen solchen Proxy hat, kann `uploadChunkMB` erhöhen. Danach steht „Im Browser öffnen"
bereit – die Adresse kommt als `webUrl` vom Server, sie wird nicht geraten.

- **Ziel:** Projekt → Video → Fassung. Sowohl das Projekt als auch das Video
  lassen sich hier neu anlegen – eine Produktion kann also komplett aus Resolve
  heraus entstehen. Beim neuen Projekt gehört der **Kunde** dazu: Er geht in die
  Download-Dateinamen ein (`260802_Kunde_Teaser_v1_1080p25.mov`) und damit auch
  in den Namen, unter dem die Zweitablage im Projektordner landet. Ein Projekt,
  das es noch nicht gibt, hat keine Videos – die Videoauswahl steht dann fest
  auf „neu", statt eine leere Liste anzubieten.
- **Projektliste:** Die Projekte stehen als `2601_Kunde_Kampagne-Fruehjahr` da –
  am Schnittplatz sucht man nach der **Projektnummer**, sie steht auf dem
  Auftrag und im Projektordner. Das Format ist eine Vorlage
  (`projectListFormat`, auch im Installer): `{nummer}`, `{kunde}`, `{projekt}`,
  beliebig umstellbar. Was fehlt, fällt samt Trenner weg – ein Projekt ohne
  Nummer heißt `Kunde_Kampagne`, nicht `_Kunde_Kampagne`.

  Die Nummer kommt aus einem **benutzerdefinierten Projektfeld** in Klappe
  (`projectNumberField`, ab Werk „Projektnummer"; Groß/klein und Trennzeichen
  sind beim Vergleich egal). Gibt es keins, wird eine Ziffernfolge am Anfang
  des Projektnamens genommen und dort weggelassen, damit sie nicht zweimal
  dasteht. „4K Testschnitt" wird dabei nicht zur Nummer 4 – erkannt werden nur
  zwei bis acht Ziffern mit einem Trennzeichen dahinter.

  Diese Vorlage gilt **nur für die Anzeige**. Der Dateiname folgt weiterhin
  Klappes Schema, damit die Datei heißt wie der Download.

  **Sortiert wird nach dem, was in der Zeile steht** – nicht nach der Ordnung
  des Servers (zuletzt geändert zuerst). Projekte mit Nummer stehen damit vor
  denen ohne, und die fangen mit dem Kundennamen an: genau die Ordnung, in der
  im Haus gesucht wird. Nummern zählen als Zahlen (`999` vor `2601`), Umlaute
  stehen, wo man sie sucht.
- **Archivierte Projekte** stehen nicht in der Liste: Dort wird nichts mehr
  aktualisiert, ein Upload hinein wäre fast immer ein Versehen. Eine Ausnahme
  gilt für das Projekt, auf das die offene Timeline schon zeigt – es
  stillschweigend verschwinden zu lassen hieße, dass die Auswahl auf ein
  anderes fällt und niemand sieht, warum.
- **Bereich:** ab Werk wie in Resolve – In/Out, wenn gesetzt, sonst die ganze
  Timeline. Der verwendete Bereich wandert in die Zuordnung; er ist der
  Frame-Offset für Marker und Overlays.

  > **Wie der Bereich gesetzt wird, sagt Resolve selbst.** Zwei Dinge sind
  > nicht dokumentiert, und beide hat das Plugin anfangs geraten:
  >
  > 1. **Die Zählweise.** `MarkIn`/`MarkOut` sind nur als „int" beschrieben –
  >    ob ab Timeline-Anfang gezählt oder inklusive Start-Timecode, steht
  >    nirgends. Bei einer Timeline ab 01:00:00:00 liegt die falsche Lesart eine
  >    Stunde hinter dem eigenen Ende, und Resolve verwirft sie stillschweigend.
  > 2. **Die Art, es zu setzen.** `SelectAllFrames` schaltet den Bereich aus,
  >    wenn es `True` ist – ob Resolve den Schalter und die Zahlen in *einem*
  >    Aufruf zusammen annimmt, ob die Reihenfolge zählt oder ob der Schalter
  >    überhaupt nötig ist, sagt die Doku nicht.
  >
  > Also probiert das Plugin beides durch: drei Zählweisen × vier Arten, jeweils
  > einen Render-Auftrag anlegen und ihn **zurücklesen**. Nur wenn Resolve den
  > Bereich bestätigt, wird gerendert; was sich bewährt hat, gilt für den Rest
  > der Sitzung. Das kostet ein paar Aufrufe und keinen einzigen Frame –
  > gerendert wird erst, wenn der Auftrag stimmt.
  >
  > **Das Render-Preset bleibt dabei unangetastet.** Es ist das Arbeitsmittel
  > des Hauses; ein Plugin, das es umschreibt, damit sein Export klappt, hat die
  > Rollen verwechselt.
  >
  > Bestätigt Resolve keine der Varianten, bricht der Lauf **vor** dem Rendern
  > ab. Ein Master, der die ganze Timeline enthält statt der dreißig Sekunden,
  > fällt sonst erst auf, wenn er als Fassung beim Kunden steht.
  >
  > **Kommt trotzdem alles heraus**, sagt schon die Statuszeile vor dem Rendern,
  > welcher der beiden Fälle es ist: „Kein In/Out in der Timeline gesetzt" heißt,
  > dass das Plugin gar keinen Bereich gesehen hat – etwas anderes als ein
  > Bereich, den Resolve ignoriert. Mehr steht in
  > *Einstellungen → Diagnose → In/Out-Bereich prüfen*: Dort kommt
  > `GetMarkInOut()` wörtlich zurück, dazu je Versuch „gesetzt" gegen „Auftrag
  > meldet".
- **Fassung ersetzen:** ein Schritt. Die alte Fassung derselben Nummer weicht
  beim Abschluss in einer Transaktion. **Achtung:** Ihre Kommentare
  verschwinden mit ihr – sie hängen an Frames eines Ausspielens, das es dann
  nicht mehr gibt. Das Panel fragt vorher nach.

### Der Dateiname

Der Master heißt **so, wie ihn der Kunde später herunterlädt**:

```
260805_Kunde_Kampagne_Teaser_v3_1080p25.mov
JJMMTT_Kunde__Projekt__Video___Nr__Auflösung
```

Ohne Endfassungs-Haken steht `_Vorschau` hinter der Nummer, genau wie in
Klappe. Gebaut wird der Name **im Plugin und vor dem Rendern** – Resolve
schreibt die Datei über `CustomName` gleich richtig, und von dort geht sie
unverändert beide Wege: hoch nach Klappe und in die lokale Ablage. Was online
unter der Fassung steht, ist derselbe Name wie der im Projektordner.

Vorher hieß die Datei nach der Timeline (`Teaser_ohne_Musik_v4b_FINAL2_
20260805231900.mov`), und genau das stand danach in Klappe. Timeline-Namen sind
Arbeitsnamen; sie gehören nicht zum Kunden.

> **Warum der Name nicht vom Server kommt.** Alles darin steht schon im Dialog:
> Kunde und Projekt an der Auswahl, das Video daneben, die Nummer im
> Aufklappmenü (dort steht sie sichtbar, damit man vorher weiß, wie die Datei
> heißen wird), das Datum ist heute, und den Endfassungs-Haken setzt ein Mensch.
> Eine Datei, die hier liegt, soll nicht davon abhängen, ob eine Anfrage
> durchkam. Das Schema selbst ist aus Klappe abgeschrieben
> (`packages/shared/src/filenames.ts`) – mitsamt seinen Tests, damit ein
> Auseinanderlaufen hier auffällt und nicht erst im Projektordner.

Ein Stück ist eine **Annahme**: die Auflösung. Sie kommt aus Resolves
Timeline- bzw. Ausgabe-Auflösung; ob ein Render-Preset zusätzlich skaliert,
sagt die Scripting-API nicht. Deshalb wird der Name nach dem Upload gegen
Klappes `downloadFilename` gehalten – der stammt aus der fertig verarbeiteten
Datei. Ein Unterschied steht als Hinweis im Ergebnis, statt still danebenzuliegen.
Gibt Resolve keine brauchbaren Maße heraus, fällt der Auflösungsteil weg; ein
geratenes `1080p` an einem 2160p-Master wäre schlimmer als gar keins.

### Hochladen und lokal ablegen

Zwei Haken im Upload-Dialog, beide einzeln:

- **Nach Klappe hochladen** – ab Werk gesetzt.
- **Master lokal ablegen** – dazu ein Ordner, typischerweise der Projektordner
  auf dem Medien-Server.

Gerendert wird **einmal**, in den Zwischenordner. Von dort geht die Datei zwei
Wege **gleichzeitig**: hoch nach Klappe und hinüber in die Ablage. Nacheinander
wäre der Schnittplatz doppelt so lange belegt – ein UHD-Master über ein
Netzlaufwerk zu kopieren dauert etwa so lange wie das Hochladen.

Ohne Upload entsteht in Klappe **nichts**: keine Fassung, keine Zuordnung der
Timeline, keine interne Runde und keine KI-Kennzeichnung. Die Auswahl bleibt
trotzdem stehen, denn Projekt, Video, Nummer und der Endfassungs-Haken
bestimmen weiterhin den Dateinamen. Beide Haken aus wäre ein Master, den gleich
darauf niemand mehr hat – das lehnt das Panel ab.

Zwei Regeln für die Ablage, weil in diesem Ordner fremde Arbeit liegt: **nichts
überschreiben** (ein belegter Name bekommt `-2`, `-3`, …) und **kein
Bruchstück hinterlassen** – bricht die Kopie ab, wird die halbe Datei
weggeräumt. Eine gescheiterte Kopie lässt den Upload unberührt; sie steht als
Warnung im Erfolgsdialog.

Der Pfad in den Einstellungen (und im Installer) ist die **Vorgabe**: Steht
dort einer, ist der Haken im Dialog vorbelegt. Was im Dialog geändert wird,
gilt für diesen einen Lauf und wandert nicht zurück in die Einstellungen.

### Stapel – mehrere Timelines auf einmal

Der Reiter **Stapel** listet alle Timelines des offenen Resolve-Projekts, je
Zeile mit dem Bereich, der ausgespielt würde (`GetMarkInOut()` lässt sich an
jeder Timeline fragen, nicht nur an der aktiven – deshalb muss man nicht
zehnmal umschalten, um zu sehen, was passieren wird).

Angehakt wird, was mitsoll; darunter steht je Zeile das **Video in Klappe**,
daneben die **Fassungsnummer**. Ist eine Timeline schon zugeordnet, zeigt sie
von selbst auf ihr Video.

Bei „neues Video" erscheint ein **Namensfeld** mit dem Timeline-Namen als
Vorschlag. Nur als Vorschlag: Timelines heißen `Teaser_v4b_FINAL2`, und das
Video in Klappe soll `Teaser` heißen dürfen, ohne dass dafür erst die Timeline
umbenannt werden muss.

Die **Fassungsnummer** darf leer bleiben – dann zählt Klappe weiter, und der
Stapel holt sich die Nummer direkt vor dem Rendern (sie steht im Dateinamen).
Eine eingetragene Nummer gilt; Nachkommastellen sind erlaubt (`2.5`). Ist sie
schon vergeben, scheitert **diese eine** Zeile mit einer klaren Meldung – der
Stapel läuft weiter.

**Ein Projekt für den ganzen Stapel.** Das ist eine bewusste Vereinfachung: Eine
Projektauswahl in jeder Zeile wäre nicht nur unübersichtlich, sie wäre auch eine
Anfrage je Zeile, nur um die Videoliste zu füllen. Wer in zwei Projekte
ausspielen will, macht zwei Stapel.

Gerendert wird **eine nach der anderen** – Resolve rechnet nicht zweimal
gleichzeitig, parallel wäre langsamer. Der Upload einer Timeline läuft
allerdings schon, während die nächste rendert, denn jeder Durchgang ist der
normale Einzelablauf: Overlay-Spur ausblenden, rendern, hochladen, Zweitablage,
Zuordnung, Nachträge.

Zwei Dinge, die den Alltag retten:

- **Ein gescheiterter Export hält die anderen nicht auf.** Ein Stapel läuft über
  die Mittagspause; am Ende will man die neun fertigen sehen und nicht neun
  ungetane, weil die erste Timeline einen Fehler hatte. Was schiefging, steht
  hinterher je Zeile da.
- **Die Fassungsnummer wird je Timeline frisch geholt**, direkt vor dem Rendern.
  Sie wandert in den Dateinamen, und zwischen „Stapel starten" und der achten
  Timeline können Stunden liegen.

Am Ende steht die Timeline wieder auf der, die vorher aktiv war – ein Stapel
soll Resolve nicht heimlich umstellen. **Abbrechen** hält nach der laufenden
Timeline an, nicht mitten im Rendern.

Die KI-Kennzeichnung bleibt im Stapel unangetastet: Sie hängt am Video und gilt
für alle Fassungen – das gehört in den Einzeldialog, wo man den Stand des Videos
vor sich hat.

### Der Zwischenordner

Resolve rendert erst eine Datei, dann wird sie übertragen. Ein UHD-Master ist
schnell 40 GB groß und entsteht in einem Ordner, den niemand ansieht – deshalb
führt das Plugin **Buch** über jede Datei, die es dort anlegt
(`~/.klappe-davinci/renders.json`), und räumt nur auf, was darin steht. Jeder
Lauf bekommt darin einen **eigenen Unterordner** – der Master trägt seinen
richtigen Namen, und der ist, anders als ein Zeitstempel, nicht eindeutig. Nach
Namensmuster zu löschen wäre der Weg, an dessen Ende in einem gemeinsamen
Arbeitsverzeichnis fremdes Material fehlt.

| Lage | Was passiert |
| --- | --- |
| Upload fertig | Die Datei wird sofort gelöscht. |
| Render bricht ab | Resolves Fragment wird sofort gelöscht – es ist wertlos. |
| Upload scheitert oder wird abgebrochen | Die Datei **bleibt**: Sie war vielleicht eine Stunde Rendern, und ein zweiter Anlauf soll sie benutzen können. |
| Resolve oder das Panel stürzt ab | Die Datei bleibt und wird beim nächsten Start wieder zum Aufräumen freigegeben. |

Liegen gebliebene Dateien verschwinden **beim nächsten Upload**, sobald sie
älter als 24 Stunden sind. In den Einstellungen steht unter *Zwischenordner*,
was gerade dort liegt und wie viel Platz es belegt; **Reste löschen** räumt
sofort auf und fasst dabei nie an, was gerade übertragen wird.

### Panel schließen während eines Uploads

Das Fenster zu schließen beendet das Plugin. Läuft dabei ein Upload, fragt das
Panel vorher nach und bricht auf Wunsch **sauber** ab: Die Overlay-Spur wird
wieder eingeblendet und der Zwischen-Master ordentlich vermerkt, statt als
„wird gerade benutzt" liegen zu bleiben. Die schon übertragenen Bytes verwirft
Klappe – ein neuer Anlauf beginnt eine neue Sitzung, muss aber nicht noch
einmal rendern.

Stirbt der Prozess hart (Resolve-Absturz), kann die Overlay-Spur ausgeblendet
zurückbleiben. Dann hilft **Zeichnungen einblenden** im Panel.

### Interne Fassungen

Ab Werk lädt das Panel **immer intern** hoch: So geht nichts zum Kunden, bevor
jemand daraufgeschaut hat. Der Erfolgsdialog sagt das auch – neben dem Link
steht „Diese Fassung ist intern – der Kunde sieht sie noch nicht."

**Endfassung** und **KI-Kennzeichnung** stehen als Haken im Dialog. Die
KI-Kennzeichnung wird dabei **vom Video gelesen**: Steht sie an einer früheren
Fassung schon, ist der Haken beim Öffnen gesetzt und die Arten sind angehakt.
Das ist nicht nur Bequemlichkeit – sie gilt fürs ganze Video, und wer sie beim
Hochladen nicht neu setzte, nähme sie sonst versehentlich wieder weg.
Geschrieben wird nur, wenn sich gegenüber dem Video etwas geändert hat. Beides
lässt sich beim Anlegen der Upload-Sitzung nicht mitgeben – `isFinal` gehört an
die Fassung, die erst mit dem letzten Block entsteht, und die KI-Kennzeichnung
hängt am **Video**. Das Panel trägt sie deshalb nach, sobald die Fassung fertig
ist. Scheitert einer der beiden Nachträge, ist die Fassung trotzdem oben und die
Warnung steht im Ergebnis.

> Der Endfassungs-Haken steht schon **im Dateinamen**, bevor gerendert wird:
> Ohne ihn trägt die Datei ein `_Vorschau`, genau wie der Download in Klappe.
> Der Nachtrag an die Fassung ändert daran nichts mehr – er betrifft nur, was
> in Klappe steht.
>
> Die KI-Kennzeichnung gilt fürs ganze Video, also auch für die schon
> vorhandenen Fassungen – das steht so im Dialog.

> **Freigeben gibt es im Plugin bewusst nicht.** Eine Fassung freizugeben heißt,
> sie dem Kunden zu zeigen – das gehört ans Ende einer Runde, in der jemand den
> Film wirklich angesehen hat, nicht an das Ende eines Uploads. Ein Knopf
> direkt neben „fertig hochgeladen" lädt genau dazu ein, ihn im Schwung
> mitzudrücken. Das Panel gibt deshalb nur den Weg dorthin: **Im Browser
> öffnen** zum Ansehen und **Link kopieren** für die Kollegen. Freigegeben wird
> danach in Klappe.

Zwei Dinge können das ändern:

- **Der Server.** Ist die interne Runde dort abgeschaltet
  (`GET /v1/settings/fassungen` → `internalEnabled: false`), wird immer extern
  hochgeladen; der Server würde `internal: true` ohnehin abweisen.
- **`internalMode`.** In den Einstellungen (oder gleich im Installer) auf
  `wahl` gestellt, entscheidet ein Haken im Upload-Dialog je Fassung –
  vorbelegt nach `internalByDefault` des Servers.

Entschieden wird die Sache im Hauptprozess, nicht in der Oberfläche: Der Haken
ist ein Vorschlag, die Regel steht in `internalEntscheidung()` und gilt auch,
wenn das Panel etwas anderes schickt.

### Marker

**Marker setzen** holt die Kommentare der zugeordneten Fassung und legt sie in
die Timeline:

- **Ein Marker je Frame.** Resolve lässt nicht mehr zu; mehrere Kommentare und
  ihre Antworten stehen deshalb untereinander in einem Marker, Antworten mit
  `↳` eingerückt.
- **Farbe:** Pink für offene, Rose für erledigte Kommentare. Frames, auf denen
  offene und erledigte gemischt liegen, gelten als offen. Beides ist in den
  Einstellungen änderbar – Grün, Blau, Orange und Beige sind im Haus belegt.
- **Wiedererkannt wird über `customData`**, nicht über die Farbe: Sie wandert im
  Resolve-Projekt mit und ist auch auf einem anderen Rechner lesbar. Ein
  zweiter Durchlauf ergänzt Neues, ersetzt Geändertes und entfernt, was in
  Klappe gelöscht wurde.
- Allgemeine Kommentare (ohne Frame) landen mit dem Vermerk „Allgemein" auf dem
  ersten Bild; abschaltbar.

### Zeichnungen

**Zeichnungen einfügen** holt zu jedem Kommentar mit Anmerkung ein
transparentes PNG (`GET /v1/comments/:id/annotation.png`, mit `ETag` – ein
zweiter Durchlauf überträgt nichts noch einmal) und legt es auf eine oberste
Videospur namens `KLAPPE`. Die Spur wird danach **gesperrt, bleibt aber
sichtbar** – abgeschaltet sähe man die Zeichnung ja nicht, und genau dafür ist
sie da.

Die Standdauer ist **ein Frame** – genau wie im Browser, wo die Zeichnung zu
genau diesem Bild gehört. In den Einstellungen lässt sie sich verlängern.

> **Damit kein Kringel im Master landet:** Vor dem Ausspielen über *Rendern und
> hochladen* schaltet das Panel die Spur selbst ab und danach wieder ein. Wer
> über Resolves **Deliver-Seite von Hand** exportiert, drückt vorher
> **Zeichnungen ausblenden** – dort weiß das Plugin nichts von dem Export, und
> ein eingebrannter Kringel fällt erst beim Kunden auf.

Fehlt eine PNG-Datei am gemeinsamen Ablageort (andere Produktion, anderer
Pfad), wird sie aus den Vektordaten des Kommentars **lokal neu gezeichnet** –
dieselben Regeln wie im Browser, also derselbe Strich.

### Kommentar-Panel

Liste mit Autor, Timecode, Text, Antworten und Erledigt-Status, Filter
„offene/alle". Ein Klick auf den Timecode setzt den Playhead – mit dem
Render-Offset verrechnet, also frame-genau. Das Antwortfeld schreibt direkt
nach Klappe.

### Aufräumen

**Aufräumen** nimmt alle Klappe-Marker und alle Klappe-Overlays wieder heraus –
auch solche, die ein anderer Rechner gesetzt hat. Liegt fremdes Material auf
der `KLAPPE`-Spur, bleibt die Spur stehen und nur unsere Clips verschwinden.

---

## Zuordnung Timeline ↔ Fassung

Die Zuordnung ist bewusst locker: Timelines werden versioniert, ein Video hat
mehrere, und nicht jeder Export ist eine Fassung. Das Plugin **schlägt deshalb
nur vor, der Mensch bestätigt immer.**

Gemerkt wird sie in `klappe-mapping.json` – am konfigurierten gemeinsamen Ort
(Medien-Server) oder in `~/.klappe-davinci/`. Ein Eintrag hält die Timeline-ID
(`GetUniqueId()`, wandert mit dem Projekt), das Ziel in Klappe, den
Render-Bereich und den Timeline-Startframe.

Nach einem Upload aus dem Panel steht sie von selbst da. Wer **von Hand
exportiert und im Browser hochgeladen** hat, verknüpft sie über *Kommentare →
Fassung zuordnen*: Projekt, Video, Fassung – und den **Render-Anfang**, falls
nicht ab dem ersten Bild der Timeline exportiert wurde. Der Knopf *In/Out
übernehmen* holt ihn aus dem gesetzten In/Out. Das ist ein eigener Vorgang und
startet keinen Upload; **Zuordnung lösen** nimmt sie wieder zurück.

> **Warum der Render-Anfang wichtig ist:** Klappe zählt ab dem ersten Bild der
> hochgeladenen Datei. Wurde ab Timeline-Frame 500 exportiert, ist
> Klappe-Frame 0 genau dort – ohne diese Angabe säßen alle Marker um 500
> Frames daneben.

---

## Einstellungen

`~/.klappe-davinci/config.json` (der Token steht dort **nicht**):

| Feld | Bedeutung |
| --- | --- |
| `serverUrl` | Adresse der Klappe-Instanz |
| `language` | `auto` (Vorgabe), `de` oder `en` |
| `internalMode` | `immer` (Vorgabe) oder `wahl` |
| `standardPresetsMode` | `keine` (Vorgabe), `auswahl` oder `alle` – für die **mitgelieferten** Presets |
| `renderPresetsStandard` | die Auswahl bei `auswahl` |
| `defaultPreset` | vorgewähltes Preset im Upload-Dialog; leer = das erste |
| `standardPresetsExtra` | Namen, die zusätzlich als mitgeliefertes Preset gelten |
| `markerColor` / `markerColorResolved` | Markerfarben offen / erledigt |
| `markGeneralComments` | Allgemeine Kommentare als Marker auf Frame 0 |
| `overlayFrames` | Standdauer der Zeichnungen in Frames (Vorgabe 1) |
| `overlayTrackName` / `overlayBinName` | Namen von Spur und Bin |
| `overlayPath` | Ablage der PNGs; leer = `~/.klappe-davinci/overlays` |
| `mappingPath` | Ablage der Zuordnung; leer = `~/.klappe-davinci` |
| `renderDir` | Zwischenordner fürs Rendern; leer = Systemtemp |
| `projectListFormat` | Wie Projekte in den Listen stehen: `{nummer}`, `{kunde}`, `{projekt}` |
| `projectNumberField` | Projektfeld in Klappe, aus dem die Nummer kommt |
| `uploadChunkMB` | Blockgröße des Uploads in MB (Vorgabe 4) |
| `archiveDir` | Vorgabe für die zusätzliche lokale Ablage; leer = Haken aus |

---

## Sprache

Das Panel spricht Deutsch und Englisch. Welche Sprache gilt, entscheidet diese
Kette – die erste Stufe, die eine Antwort hat, gewinnt:

1. **Die Einstellung im Panel**, wenn sie nicht auf *Automatisch* steht.
2. **Die eigene Wahl im Klappe-Konto** (`UserDto.locale`). Wer sich die Web-App
   auf Englisch gestellt hat, will das Plugin nicht auf Deutsch.
3. **Die Vorgabe der Instanz** (`GET /v1/branding` → `defaultLocale`).
4. **Die Systemsprache des Rechners.**
5. **Englisch.** Nicht Deutsch: Vor der Kopplung weiß das Plugin nicht, wer
   davorsitzt, und wer kein Deutsch kann, findet in einer deutschen Oberfläche
   nicht einmal die Einstellung, um sie umzustellen.

In den Einstellungen steht neben der Auswahl, **woher** die Sprache gerade
kommt – sonst wäre *Automatisch* eine Black Box.

### Eine Sprache hinzufügen

**Der deutsche Satz ist der Schlüssel** – dasselbe Verfahren wie in der
Klappe-API (`apps/api/src/i18n/api-messages.ts`). Im Code steht überall ein
lesbarer Satz, kein Kürzel wie `upload.error.offset`; übersetzt wird erst beim
Anzeigen. Fehlt ein Eintrag, geht Deutsch hinaus – nie ein leerer Knopf.

1. `src/locales/en.js` kopieren, etwa nach `fr.js`, und übersetzen.
2. In `src/i18n.js` eine Zeile in `KATALOGE` ergänzen und das Kürzel in
   `LOCALES` und `LOCALE_NAMES` eintragen.
3. In `src/ui/index.html` eine `<option>` zur Sprachwahl.

`npm test` prüft dabei mit: Jeder `t()`-Aufruf im Quelltext muss einen Eintrag
haben, die Platzhalter müssen auf beiden Seiten dieselben sein, und ein Satz,
den es im Code nicht mehr gibt, darf nicht im Katalog stehen bleiben.

Das feste HTML braucht **keine** Markierungen: Weil der deutsche Satz der
Schlüssel ist, geht das Panel beim Start einmal durch die Textknoten,
`placeholder` und `title` und tauscht, was im Katalog steht.

Nicht übersetzt sind die Installer – die laufen einmal beim Einrichten und
richten sich an den, der das Haus verwaltet.

## Bekannte Grenzen

- **Resolve Free wird nicht unterstützt** – Workflow-Panels sind Studio-only.
- **Der „Auto Track Selector" ist per API nicht steuerbar.** Spur-Lock und
  Spur-Disable setzt das Plugin selbst (`SetTrackLock`, `SetTrackEnable`); ob
  die Auswahl dem Playhead folgt, bleibt Handarbeit.
- **Ein Marker je Frame** – siehe oben, das ist eine Grenze von Resolve.
- **`?since=` erkennt keine Löschungen.** Für Marker und Overlays wird deshalb
  immer die volle Kommentarliste geholt und verglichen.
- **Ein Gastzugang darf `internal` nicht setzen** (`403`); der Haken erscheint
  dann gar nicht erst. Ein Agenturkonto darf es (ab Klappe 1.12) in den
  Projekten seines Kunden.
- **Windows ist ungetestet.** Die Test-Checkliste steht in
  [`docs/test-checkliste.md`](docs/test-checkliste.md).

---

## Entwicklung

```bash
npm install
npm test
```

Getestet wird, was ohne laufendes Resolve prüfbar ist: Frame- und
Timecode-Mathematik, die Gruppierung der Kommentare zu Markern, der
Abgleichsplan, die Ablagepfade. Alles, was Resolve oder den Server anfasst,
gehört in die Test-Checkliste.

```
src/
├── main.js        Electron-Hauptprozess, IPC
├── preload.js     die Brücke ins Panel
├── resolve.js     Brücke zur Resolve-Scripting-API
├── api.js         HTTP-Client (401/403/404/429 nach den „Regeln des Hauses")
├── auth.js        Gerätekopplung
├── rechte.js      was das Konto darf (capabilities, sonst aus der Rolle)
├── secrets.js     Token im Schlüsselbund
├── config.js      Einstellungen
├── frames.js      Frame- und Timecode-Mathematik
├── mapping.js     Sidecar Timeline ↔ Fassung
├── tus.js         Upload-Protokoll
├── upload.js      Rendern und Hochladen
├── comments.js    Kommentare lesen und schreiben
├── markers.js     Kommentare ↔ Marker
├── annotation.js  Zeichnung als PNG (Server, sonst selbst)
├── overlays.js    Overlay-Spur
└── ui/            das Panel (HTML/CSS/JS ohne Framework)
```

## Lizenz

AGPL-3.0-only, wie Klappe selbst.
