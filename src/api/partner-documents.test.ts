import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadRegistrationDocuments, readRegistrationDocument } from './partner-documents';
import { staffRequest } from './staff-auth';
vi.mock('./staff-auth', async original => ({ ...await original<typeof import('./staff-auth')>(), staffRequest: vi.fn() }));
const file = { id: '91', version: 2, type: 'business_licence', location_id: null, location_label: null, mime: 'application/pdf', size: 9, uploaded_at: '2026-12-01T08:00:00Z', available: true };
const response = () => ({ data: [file], meta: { record_version: 3, business_version: 4, server_time: '2026-12-01T08:00:00Z', request_id: null } });
beforeEach(() => vi.mocked(staffRequest).mockReset());
describe('registration document transport', () => {
  it('decodes metadata but rejects private paths, unsupported MIME and oversized files', async () => {
    vi.mocked(staffRequest).mockResolvedValue(response());
    expect((await loadRegistrationDocuments('shops', '7')).data[0]).toEqual(file);
    for (const invalid of [{ ...file, path: 'private/file.pdf' }, { ...file, mime: 'text/html' }, { ...file, size: 5_242_881 }]) {
      vi.mocked(staffRequest).mockResolvedValue({ ...response(), data: [invalid] });
      await expect(loadRegistrationDocuments('shops', '7')).rejects.toMatchObject({ code: 'unavailable' });
    }
  });
  it('uses a fresh one-use key on each protected POST and propagates cancellation', async () => {
    const blob = new Blob(['%PDF-test'], { type: 'application/pdf' }), controller = new AbortController();
    vi.mocked(staffRequest).mockResolvedValue(blob);
    const command = { version: 3, business_version: 4, document_version: 2, confirmed: true as const, purpose: 'TEST review evidence', reason: 'TEST review evidence' };
    await readRegistrationDocument('partners', '7', '91', command, controller.signal);
    await readRegistrationDocument('partners', '7', '91', command, controller.signal);
    const calls = vi.mocked(staffRequest).mock.calls;
    expect(calls[0]).toEqual(['/api/v1/admin/console/partners/7/registration-documents/91/evidence', command, controller.signal, false, expect.any(String), 'POST', 'blob']);
    expect(calls[0]![4]).not.toEqual(calls[1]![4]);
    vi.mocked(staffRequest).mockResolvedValue(new Blob());
    await expect(readRegistrationDocument('shops', '7', '91', command)).rejects.toMatchObject({ code: 'unavailable' });
  });
});
