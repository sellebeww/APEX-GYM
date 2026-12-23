import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { MembershipPlan, PtPackage } from '../../types';
import { rupiah } from '../../lib/finance';
import { Modal } from '../common/Modal';

const field = 'w-full bg-surface-2 border border-line-strong rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white';
const label = 'block text-zinc-400 text-xs font-semibold mb-1.5';

type Item = MembershipPlan | PtPackage;
const NEW_PLAN: MembershipPlan = { id: '', name: '', durationDays: 30, price: 0, periodLabel: 'per bulan', features: [], isActive: true };
const NEW_PACKAGE: PtPackage = { id: '', name: '', sessionCount: 4, price: 0, pricePerSession: 0, description: '', isActive: true };
const isPlan = (item: Item): item is MembershipPlan => 'durationDays' in item;

const EditForm: React.FC<{ item: Item; onClose: () => void }> = ({ item, onClose }) => {
  const { addPlan, addPtPackage, updatePlan, updatePtPackage, showToast } = useApp();
  const plan = isPlan(item);
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState(item.id ? String(item.price) : '');
  const [quantity, setQuantity] = useState(String(plan ? item.durationDays : item.sessionCount));
  const [periodLabel, setPeriodLabel] = useState(plan ? item.periodLabel : '');
  const [details, setDetails] = useState(plan ? item.features.join('\n') : item.description);
  const [isPopular, setIsPopular] = useState(!!item.isPopular);
  const [isActive, setIsActive] = useState(!!item.isActive);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const common = { name, price: Number(price), isPopular, isActive };
    setBusy(true);
    let res;
    if (plan) {
      const data = { ...common, durationDays: Number(quantity), periodLabel, features: details.split('\n').map(s => s.trim()).filter(Boolean) };
      res = await (item.id ? updatePlan(item.id, data) : addPlan(data));
    } else {
      const data = { ...common, sessionCount: Number(quantity), description: details };
      res = await (item.id ? updatePtPackage(item.id, data) : addPtPackage(data));
    }
    setBusy(false);
    if (!res.success) return setError(res.message);
    showToast(res.message, 'success');
    onClose();
  };

  return (
    <form onSubmit={submit} className="p-6 space-y-4">
      <h2 className="text-base font-bold text-white pr-8">{item.id ? 'Ubah paket' : 'Tambah paket'}</h2>
      <div>
        <label htmlFor="cat-name" className={label}>Nama paket</label>
        <input id="cat-name" required minLength={3} maxLength={80} value={name} onChange={e => setName(e.target.value)} className={field} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="cat-price" className={label}>Harga (Rp)</label>
          <input id="cat-price" type="number" required min={1} step={1} value={price} onChange={e => setPrice(e.target.value)} className={`${field} font-mono`} aria-describedby="cat-price-preview" />
          <p id="cat-price-preview" className="text-[11px] text-zinc-400 mt-1">{rupiah(Number(price) || 0)}</p>
        </div>
        <div>
          <label htmlFor="cat-qty" className={label}>{plan ? 'Masa aktif (hari)' : 'Jumlah sesi'}</label>
          <input id="cat-qty" type="number" required min={1} step={1} value={quantity} onChange={e => setQuantity(e.target.value)} className={`${field} font-mono`} />
        </div>
      </div>
      {plan && (
        <div>
          <label htmlFor="cat-period" className={label}>Keterangan periode</label>
          <input id="cat-period" required maxLength={60} value={periodLabel} onChange={e => setPeriodLabel(e.target.value)} className={field} />
        </div>
      )}
      <div>
        <label htmlFor="cat-details" className={label}>{plan ? 'Manfaat (satu per baris)' : 'Deskripsi'}</label>
        <textarea id="cat-details" rows={5} maxLength={plan ? 1500 : 500} value={details} onChange={e => setDetails(e.target.value)} className={`${field} resize-none`} aria-describedby="cat-details-hint" />
        <p id="cat-details-hint" className="text-[11px] text-zinc-400 mt-1">Tulis hanya yang benar-benar diberikan. Bonus dan diskon di sini tidak diterapkan otomatis.</p>
      </div>
      <label className="flex items-center gap-2 text-xs text-zinc-300">
        <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} /> Dijual ke member
      </label>
      <label className="flex items-center gap-2 text-xs text-zinc-300">
        <input type="checkbox" checked={isPopular} onChange={e => setIsPopular(e.target.checked)} /> Beri label populer (hanya satu paket per jenis)
      </label>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-zinc-200 disabled:opacity-40">
        {busy ? 'Menyimpan…' : 'Simpan paket'}
      </button>
    </form>
  );
};

export const AdminCatalog: React.FC = () => {
  const { membershipPlans, ptPackages } = useApp();
  const [editing, setEditing] = useState<Item | null>(null);

  const section = (title: string, items: Item[], blank: Item) => (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-white">{title}</h2>
        <button onClick={() => setEditing(blank)} aria-label={`Tambah paket ${title}`} className="px-3 py-2 rounded-lg bg-white text-black text-xs font-bold hover:bg-zinc-200 transition-colors">
          Tambah paket
        </button>
      </div>
      <ul className="bg-surface rounded-2xl border border-line divide-y divide-line">
        {items.map(item => (
          <li key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-bold text-white text-sm">{item.name}</p>
              <p className="text-zinc-400 mt-0.5">
                {isPlan(item) ? `${item.durationDays} hari` : `${item.sessionCount} sesi · ${rupiah(item.pricePerSession)} / sesi`}
                {item.isPopular && ' · Populer'}
                {!item.isActive && ' · Disembunyikan'}
              </p>
            </div>
            <div className="flex items-center justify-between gap-4 shrink-0">
              <span className="font-mono font-bold text-white text-sm">{rupiah(item.price)}</span>
              <button onClick={() => setEditing(item)} aria-label={`Ubah ${item.name}`} className="px-3 py-2 rounded-lg bg-surface-2 border border-line-strong text-white font-semibold hover:border-white transition-colors">
                Ubah
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold uppercase text-white">Paket & harga</h1>
        <p className="text-xs text-zinc-400 mt-1">Perubahan langsung berlaku untuk pesanan baru. Pesanan yang sudah dibuat memakai harga lama.</p>
      </div>
      {section('Membership', membershipPlans, NEW_PLAN)}
      {section('Personal training', ptPackages, NEW_PACKAGE)}
      <Modal isOpen={!!editing} onClose={() => setEditing(null)} label={editing?.id ? 'Ubah paket' : 'Tambah paket'}>
        {editing && <EditForm key={editing.id || 'new'} item={editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  );
};
