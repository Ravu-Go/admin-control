import { useQuery } from '@tanstack/react-query';
import { loadRegistrationDocuments, type BusinessKind, type RegistrationDocument } from '../../api/partner-documents';
import { Icon } from '../../design/Icon';
import { eatDate, useCopy, type Text } from './partner-copy';

type AppLicence = { mime: string; size: number; uploaded_at: string } | null;
type Uploads = { data: RegistrationDocument[] | undefined; pending: boolean; failed: boolean };

/**
 * The partner-portal uploads of a business. Shares its cache entry with the document reader on the same page,
 * so the list is fetched once. Pass `version` null for a summary (a linked shop whose version is not known here).
 */
export function useUploads(kind: BusinessKind, recordId: string, version: number | null): Uploads {
  const result = useQuery({ queryKey: ['registration-documents', kind, recordId, version ?? 'summary'], queryFn: ({ signal }) => loadRegistrationDocuments(kind, recordId, signal),
    retry: false, gcTime: 0, enabled: recordId !== '' });
  return { data: result.data?.data, pending: result.isPending && recordId !== '', failed: result.isError };
}

type Kind = 'business_licence' | 'tin_certificate' | 'brela_registration' | 'owner_id';
export interface DocumentState { kind: Kind; label: string; on: string | null; detail: string | null }

const mimeLabel = (mime: string, text: Text) => mime === 'application/pdf' ? 'PDF' : text('Image', 'Picha');

/**
 * One row per required document. The licence uploaded in the app and the business licence uploaded on the partner
 * portal are the same document, so either one counts. Same for the TIN certificate.
 */
export function documentStates(appLicence: AppLicence, uploads: RegistrationDocument[] | undefined, text: Text): DocumentState[] {
  const latest = (type: RegistrationDocument['type']) => (uploads ?? []).filter(file => file.type === type).sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))[0];
  const describe = (file: { mime: string; uploaded_at: string } | undefined | null) => file ? `${mimeLabel(file.mime, text)} · ${eatDate(file.uploaded_at)}` : null;
  const portalLicence = latest('business_licence');
  const licence = [appLicence, portalLicence].filter(Boolean).sort((a, b) => b!.uploaded_at.localeCompare(a!.uploaded_at))[0] ?? null;
  return [
    { kind: 'business_licence', label: text('Business licence', 'Leseni ya biashara'), on: licence?.uploaded_at ?? null, detail: describe(licence) },
    { kind: 'tin_certificate', label: text('TIN certificate', 'Cheti cha TIN'), on: latest('tin_certificate')?.uploaded_at ?? null, detail: describe(latest('tin_certificate')) },
    { kind: 'brela_registration', label: text('BRELA registration', 'Usajili wa BRELA'), on: latest('brela_registration')?.uploaded_at ?? null, detail: describe(latest('brela_registration')) },
    { kind: 'owner_id', label: text('Owner’s ID', 'Kitambulisho cha mmiliki'), on: latest('owner_id')?.uploaded_at ?? null, detail: describe(latest('owner_id')) },
  ];
}

/** Uploaded documents read green with a check; missing ones stay quiet so the eye lands on what is on file. */
export function DocumentChecklist({ appLicence, uploads, label }: { appLicence: AppLicence; uploads: Uploads; label: string }) {
  const { text } = useCopy();
  const states = documentStates(appLicence, uploads.data, text);
  const onFile = states.filter(state => state.on).length;
  return <section className="document-checklist" aria-label={label}>
    <p className="document-checklist-summary">
      {uploads.pending ? text('Checking uploads…', 'Inakagua hati…') : `${onFile} ${text('of', 'kati ya')} ${states.length} ${text('documents on file', 'hati zipo')}`}
      {uploads.failed && <span> · {text('portal uploads could not be checked', 'hati za tovuti hazikuweza kukaguliwa')}</span>}
    </p>
    <ul>
      {states.map(state => <li key={state.kind} className={state.on ? 'is-on-file' : uploads.pending ? 'is-checking' : 'is-missing'}>
        <span className="document-mark" aria-hidden="true">{state.on ? <Icon name="check" size={16}/> : null}</span>
        <span className="document-name">{state.label}</span>
        <span className="document-detail">{state.on ? <>{text('Uploaded', 'Imepakiwa')} · {state.detail}</> : uploads.pending ? text('Checking…', 'Inakagua…') : text('Not uploaded', 'Haijapakiwa')}</span>
      </li>)}
    </ul>
  </section>;
}
