import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Certification, Domain, Module, ModuleStatus, ModuleType } from '../db/types';
import { deleteDomain, deleteModule, saveCertification, saveDomain, saveModule } from '../services/actions';
import { Field, Sheet, TYPE_LABEL, useToast } from './ui';

const STATUS_LABEL: Record<ModuleStatus, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  review: 'À revoir',
  done: 'Terminé',
};

export function ModuleSheet({
  open,
  module,
  certCode,
  domains,
  defaultDomainId,
  onClose,
}: {
  open: boolean;
  module?: Module;
  certCode: string;
  domains: Domain[];
  defaultDomainId?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [domainId, setDomainId] = useState('');
  const [type, setType] = useState<ModuleType>('cours');
  const [duration, setDuration] = useState('30');
  const [link, setLink] = useState('');
  const [status, setStatus] = useState<ModuleStatus>('todo');

  useEffect(() => {
    if (!open) return;
    setTitle(module?.title ?? '');
    setDomainId(module?.domainId ?? defaultDomainId ?? domains[0]?.id ?? '');
    setType(module?.type ?? 'cours');
    setDuration(String(module?.durationMin ?? 30));
    setLink(module?.link ?? '');
    setStatus(module?.status ?? 'todo');
  }, [open, module, defaultDomainId, domains]);

  const linkValid = !link || /^https?:\/\/\S+$/i.test(link.trim());
  const dur = Number(duration);
  const valid = title.trim() && domainId && dur > 0 && linkValid;

  const save = async () => {
    if (!valid) return;
    await saveModule({
      id: module?.id,
      certCode,
      domainId,
      title: title.trim(),
      type,
      durationMin: Math.round(dur),
      link: link.trim() || undefined,
      status: module ? module.status : status,
      statusChangedAt: module?.statusChangedAt,
    });
    toast(module ? 'Module modifié' : 'Module ajouté');
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={module ? 'Modifier le module' : 'Nouveau module'}>
      <div className="col" style={{ gap: 14 }}>
        <Field label="Titre">
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre du cours ou du lab" />
        </Field>
        <Field label="Domaine">
          <select value={domainId} onChange={(e) => setDomainId(e.target.value)}>
            {domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.weight} %)
              </option>
            ))}
          </select>
        </Field>
        <div className="grid-2">
          <Field label="Type">
            <select value={type} onChange={(e) => setType(e.target.value as ModuleType)}>
              {(Object.keys(TYPE_LABEL) as ModuleType[]).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Durée (min)">
            <input type="number" inputMode="numeric" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} />
          </Field>
        </div>
        <Field label="Lien vers la page officielle" hint={linkValid ? 'Nova stocke le lien, jamais le contenu du cours.' : 'Lien invalide : il doit commencer par https://'}>
          <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://learning.servicenow.com/…" />
        </Field>
        {!module && (
          <Field label="Statut">
            <select value={status} onChange={(e) => setStatus(e.target.value as ModuleStatus)}>
              {(Object.keys(STATUS_LABEL) as ModuleStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
        )}
        <button className="btn primary lg block" disabled={!valid} onClick={() => void save()}>
          Enregistrer
        </button>
        {module && (
          <button
            className="btn subtle"
            onClick={async () => {
              if (!confirm(`Supprimer « ${module.title} » ?`)) return;
              await deleteModule(module.id);
              toast('Module supprimé');
              onClose();
            }}
          >
            <Trash2 size={15} /> Supprimer le module
          </button>
        )}
      </div>
    </Sheet>
  );
}

export function DomainSheet({
  open,
  domain,
  certCode,
  onClose,
}: {
  open: boolean;
  domain?: Domain;
  certCode: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('10');

  useEffect(() => {
    if (!open) return;
    setName(domain?.name ?? '');
    setWeight(String(domain?.weight ?? 10));
  }, [open, domain]);

  const w = Number(weight);
  const valid = name.trim() && w >= 0 && w <= 100;

  return (
    <Sheet open={open} onClose={onClose} title={domain ? 'Modifier le domaine' : 'Nouveau domaine'}>
      <div className="col" style={{ gap: 14 }}>
        <Field label="Nom">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Incident Management" />
        </Field>
        <Field label="Poids à l’examen (%)" hint="Sert à choisir le prochain module : domaine le plus lourd et le moins avancé.">
          <input type="number" inputMode="decimal" min={0} max={100} value={weight} onChange={(e) => setWeight(e.target.value)} />
        </Field>
        <button
          className="btn primary lg block"
          disabled={!valid}
          onClick={async () => {
            await saveDomain({ id: domain?.id, certCode, name: name.trim(), weight: w });
            toast(domain ? 'Domaine modifié' : 'Domaine ajouté');
            onClose();
          }}
        >
          Enregistrer
        </button>
        {domain && (
          <button
            className="btn subtle"
            onClick={async () => {
              if (!confirm(`Supprimer le domaine « ${domain.name} » et tous ses modules ?`)) return;
              await deleteDomain(domain.id);
              toast('Domaine supprimé');
              onClose();
            }}
          >
            <Trash2 size={15} /> Supprimer le domaine et ses modules
          </button>
        )}
      </div>
    </Sheet>
  );
}

export function CertSheet({
  open,
  cert,
  onClose,
}: {
  open: boolean;
  cert: Certification;
  onClose: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState(cert);
  useEffect(() => {
    if (open) setForm(cert);
  }, [open, cert]);
  const set = <K extends keyof Certification>(k: K, v: Certification[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Sheet open={open} onClose={onClose} title={`Fiche ${cert.code}`}>
      <div className="col" style={{ gap: 14 }}>
        <Field label="Nom">
          <input type="text" value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <div className="grid-2">
          <Field label="Blueprint (KB)">
            <input type="text" value={form.blueprintRef ?? ''} onChange={(e) => set('blueprintRef', e.target.value || undefined)} placeholder="KB0011560" />
          </Field>
          <Field label="Version">
            <input type="text" value={form.blueprintVersion ?? ''} onChange={(e) => set('blueprintVersion', e.target.value || undefined)} placeholder="janvier 2026" />
          </Field>
        </div>
        <Field label="Lien officiel">
          <input type="url" value={form.link ?? ''} onChange={(e) => set('link', e.target.value || undefined)} />
        </Field>
        <Field label="Date de dernière vérification">
          <input type="date" value={form.verifiedAt ?? ''} onChange={(e) => set('verifiedAt', e.target.value || undefined)} />
        </Field>
        <Field label="Notes">
          <textarea value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} style={{ minHeight: 80 }} />
        </Field>
        <button
          className="btn primary lg block"
          disabled={!form.name.trim()}
          onClick={async () => {
            await saveCertification({ ...form, name: form.name.trim() });
            toast('Fiche enregistrée');
            onClose();
          }}
        >
          Enregistrer
        </button>
      </div>
    </Sheet>
  );
}
