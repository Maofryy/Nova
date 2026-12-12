import { describe, expect, it } from 'vitest';
import { capitalize, moduleMeta } from './format';

describe('format', () => {
  it('met une majuscule au début', () => {
    expect(capitalize('demain · vendredi')).toBe('Demain · vendredi');
    expect(capitalize('')).toBe('');
  });

  it('ne répète pas le domaine déjà présent dans le titre', () => {
    expect(moduleMeta('Cours ServiceNow University · Problem Management', 'Problem Management', 'Cours')).toBe('Cours');
    expect(moduleMeta('Lab CSDM', 'CMDB et CSDM', 'Lab', 45)).toBe('CMDB et CSDM · Lab · 45 min');
  });
});
