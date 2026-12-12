import { describe, expect, it } from 'vitest';
import { CSV_TEMPLATE, parseCsv, parseImport } from './csv';

describe('parseCsv', () => {
  it('gère guillemets et séparateur point-virgule', () => {
    expect(parseCsv('a;b\n"x;y";"il dit ""oui"""\n')).toEqual([
      ['a', 'b'],
      ['x;y', 'il dit "oui"'],
    ]);
  });
});

describe('parseImport', () => {
  it('lit le modèle du PRD', () => {
    const r = parseImport(CSV_TEMPLATE);
    expect(r.headerError).toBeUndefined();
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ certCode: 'CIS-ITSM', domainName: 'Incident Management', weight: 25, type: 'cours', durationMin: 45 });
    expect(r.rows[1].type).toBe('lab');
    expect(r.rows.every((x) => x.errors.length === 0)).toBe(true);
  });

  it('signale les lignes invalides sans les écrire', () => {
    const r = parseImport('certification,domaine,poids,module,type,duree_min,lien\nCIS-ITSM,,abc,Titre,quiz,-5,pas-un-lien\n');
    expect(r.rows[0].errors).toEqual(
      expect.arrayContaining(['domaine vide', 'poids invalide « abc »', 'type inconnu « quiz »', 'durée invalide « -5 »', 'lien invalide']),
    );
  });

  it('refuse un en-tête incomplet', () => {
    expect(parseImport('titre,duree\nA,10').headerError).toMatch(/certification/);
  });
});
