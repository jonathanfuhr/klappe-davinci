import { describe, expect, it } from 'vitest';

import rechte from '../src/rechte.js';

const ALLES = {
  createProjects: true,
  createVideos: true,
  uploadVersions: true,
  setFinal: true,
  readVersionSettings: true,
};

function konto(overrides = {}) {
  return { id: 'u1', name: 'Anna Beispiel', role: 'MEMBER', ...overrides };
}

const agentur = [{ customerKey: 'beispiel-gmbh', customerName: 'Beispiel GmbH', manages: false }];

describe('Rechte vom Server', () => {
  it('nimmt die capabilities, wie sie kommen', () => {
    const agenturRechte = { ...ALLES, createProjects: false };
    expect(
      rechte.aus(konto({ role: 'GUEST', agency: agentur, capabilities: agenturRechte })),
    ).toEqual(agenturRechte);
  });

  it('glaubt dem Server auch gegen die Rolle', () => {
    // Ein Gast mit allen Rechten ist kein Widerspruch, sondern ein
    // Agenturkonto – genau dafür fragt das Plugin nicht mehr nach der Rolle.
    expect(rechte.aus(konto({ role: 'GUEST', capabilities: ALLES }))).toEqual(ALLES);
    // Und umgekehrt: Sagt der Server einem Teamkonto ab, gilt die Absage.
    expect(
      rechte.aus(konto({ role: 'MEMBER', capabilities: { ...ALLES, setFinal: false } })).setFinal,
    ).toBe(false);
  });

  it('füllt ein fehlendes Feld aus der Rolle', () => {
    expect(rechte.aus(konto({ role: 'GUEST', capabilities: { createVideos: false } }))).toEqual({
      createProjects: false,
      createVideos: false,
      uploadVersions: true,
      setFinal: false,
      readVersionSettings: false,
    });
  });

  it('nimmt nur Wahrheitswerte ernst', () => {
    // `"false"` als Zeichenkette wäre in JavaScript wahr – das soll keinem
    // Gast „Projekt anlegen" bescheren.
    expect(
      rechte.aus(konto({ role: 'GUEST', capabilities: { createProjects: 'false' } })).createProjects,
    ).toBe(false);
  });

  it('nennt nur die bekannten Rechte', () => {
    const ergebnis = rechte.aus(konto({ capabilities: { ...ALLES, deleteEverything: true } }));
    expect(Object.keys(ergebnis)).toEqual(rechte.RECHTE);
  });
});

describe('Rechte von einem älteren Server (ohne capabilities)', () => {
  it('gibt dem Team alles – wie bisher', () => {
    expect(rechte.aus(konto({ role: 'ADMIN' }))).toEqual(ALLES);
    expect(rechte.aus(konto({ role: 'MEMBER' }))).toEqual(ALLES);
  });

  it('lässt einem Gast nur, was der alte Server einem Gast erlaubt', () => {
    expect(rechte.aus(konto({ role: 'GUEST' }))).toEqual({
      createProjects: false,
      createVideos: true,
      uploadVersions: true,
      setFinal: false,
      readVersionSettings: false,
    });
  });

  it('nimmt capabilities: null wie ein Fehlen', () => {
    expect(rechte.aus(konto({ role: 'MEMBER', capabilities: null }))).toEqual(ALLES);
  });

  it('gibt ohne Konto gar nichts', () => {
    expect(Object.values(rechte.aus(null)).some(Boolean)).toBe(false);
    expect(Object.values(rechte.aus(undefined)).some(Boolean)).toBe(false);
  });
});

describe('Kontoart für die Anzeige', () => {
  it('erkennt das Team', () => {
    expect(rechte.kontoArt(konto({ role: 'ADMIN' }))).toBe('team');
    expect(rechte.kontoArt(konto({ role: 'MEMBER', agency: [] }))).toBe('team');
  });

  it('erkennt die Agentur am agency-Feld, nicht an der Rolle', () => {
    expect(rechte.kontoArt(konto({ role: 'GUEST', agency: agentur }))).toBe('agentur');
  });

  it('nennt einen Gast ohne Agentur Gast', () => {
    expect(rechte.kontoArt(konto({ role: 'GUEST' }))).toBe('gast');
    expect(rechte.kontoArt(konto({ role: 'GUEST', agency: [] }))).toBe('gast');
  });

  it('bleibt ohne Konto leer', () => {
    expect(rechte.kontoArt(null)).toBe('');
  });

  it('nennt die Kunden der Agentur', () => {
    expect(
      rechte.agenturKunden(
        konto({
          agency: [...agentur, { customerKey: 'muster-ag', customerName: '', manages: true }],
        }),
      ),
    ).toEqual(['Beispiel GmbH', 'muster-ag']);
    expect(rechte.agenturKunden(konto())).toEqual([]);
  });
});
