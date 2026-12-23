import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { CoachProfile } from '../../types';

const field = 'w-full bg-surface-2 border border-line-strong rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white';
const label = 'block text-zinc-400 text-xs font-semibold mb-1.5';
const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

interface Props {
  /** Omit to create a new coach account */
  coach?: CoachProfile;
  onDone: (created?: { id: string; name: string; password: string }) => void;
}

export const CoachForm: React.FC<Props> = ({ coach, onDone }) => {
  const { createCoach, updateCoachProfile, showToast } = useApp();
  const [form, setForm] = useState({
    fullName: coach?.fullName ?? '',
    email: '',
    phone: '',
    title: coach?.title ?? 'Personal Trainer',
    specialties: coach?.specialties.join(', ') ?? '',
    certifications: coach?.certifications.join(', ') ?? '',
    experienceYears: String(coach?.experienceYears ?? 0),
    pricePerSession: String(coach?.pricePerSession ?? ''),
    bio: coach?.bio ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof typeof form) => ({
    id: `coach-${key}`,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value }),
    className: field,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { email, phone, ...rest } = form;
    const profile = {
      ...rest,
      specialties: list(form.specialties),
      certifications: list(form.certifications),
      experienceYears: Number(form.experienceYears),
      pricePerSession: Number(form.pricePerSession),
    };
    setBusy(true);
    if (coach) {
      const res = await updateCoachProfile(coach.userId, { ...profile, version: coach.version });
      setBusy(false);
      if (!res.success) return setError(res.message);
      showToast(res.message, 'success');
      return onDone();
    }
    const res = await createCoach({ ...profile, email, phone });
    setBusy(false);
    if (!res.success || !res.data) return setError(res.message);
    onDone({ id: res.data.id, name: form.fullName, password: res.data.temporaryPassword });
  };

  return (
    <form onSubmit={submit} className="p-6 space-y-4">
      <h2 className="text-base font-bold text-white pr-8">{coach ? 'Ubah profil coach' : 'Tambah coach'}</h2>
      <div>
        <label htmlFor="coach-fullName" className={label}>Nama lengkap</label>
        <input {...bind('fullName')} required minLength={2} maxLength={120} />
      </div>
      {!coach && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="coach-email" className={label}>Email untuk login</label>
            <input {...bind('email')} type="email" required maxLength={254} />
          </div>
          <div>
            <label htmlFor="coach-phone" className={label}>Nomor telepon</label>
            <input {...bind('phone')} type="tel" required maxLength={21} />
          </div>
        </div>
      )}
      <div>
        <label htmlFor="coach-title" className={label}>Jabatan</label>
        <input {...bind('title')} required minLength={3} maxLength={120} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="coach-pricePerSession" className={label}>Tarif per sesi (Rp)</label>
          <input {...bind('pricePerSession')} type="number" required min={0} step={1} aria-describedby="coach-rate-hint" />
        </div>
        <div>
          <label htmlFor="coach-experienceYears" className={label}>Pengalaman (tahun)</label>
          <input {...bind('experienceYears')} type="number" required min={0} max={60} step={1} />
        </div>
      </div>
      <p id="coach-rate-hint" className="text-[11px] text-zinc-400">Tarif dipakai untuk menghitung komisi, bukan harga paket yang dibayar member.</p>
      <div>
        <label htmlFor="coach-specialties" className={label}>Keahlian (pisahkan dengan koma)</label>
        <input {...bind('specialties')} maxLength={600} />
      </div>
      <div>
        <label htmlFor="coach-certifications" className={label}>Sertifikasi (pisahkan dengan koma)</label>
        <input {...bind('certifications')} maxLength={800} />
      </div>
      <div>
        <label htmlFor="coach-bio" className={label}>Bio</label>
        <textarea {...bind('bio')} rows={3} maxLength={1000} />
      </div>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-zinc-200 disabled:opacity-40">
        {busy ? 'Menyimpan…' : coach ? 'Simpan profil' : 'Buat akun coach'}
      </button>
    </form>
  );
};
