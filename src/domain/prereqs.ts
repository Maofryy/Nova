import type { Certification, Prereq } from '../db/types';

export function prereqMet(p: Prereq, certs: Certification[], manual: Record<string, boolean>): boolean {
  if (p.type === 'certification') {
    if (p.certCode) return !!certs.find((c) => c.code === p.certCode)?.obtainedAt;
    if (p.anyOfPrefix) {
      const n = certs.filter((c) => c.code.startsWith(p.anyOfPrefix!) && c.obtainedAt).length;
      return n >= (p.count ?? 1);
    }
    return false;
  }
  return !!(p.key && manual[p.key]);
}

export function missingPrereqs(cert: Certification, certs: Certification[], manual: Record<string, boolean>): Prereq[] {
  return cert.prerequisites.filter((p) => !prereqMet(p, certs, manual));
}
