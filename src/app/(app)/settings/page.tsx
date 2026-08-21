"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

export default function SettingsPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "ADMIN";
  const [form, setForm] = useState<any>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then((d) => setForm(d.settings));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setMessage(res.ok ? "Saved." : "Failed to save — Admin only.");
  }

  if (!form) return <p className="text-gray-400">Loading...</p>;

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-xl font-semibold">Settings</h1>
      {!isAdmin && <p className="text-accent-amber text-sm">Only Admins can change settings.</p>}
      <form onSubmit={submit} className="card grid sm:grid-cols-2 gap-3">
        <Field label="Shop Name" value={form.shopName} onChange={(v) => setForm({ ...form, shopName: v })} disabled={!isAdmin} />
        <Field label="Phone" value={form.phone ?? ""} onChange={(v) => setForm({ ...form, phone: v })} disabled={!isAdmin} />
        <Field label="Address" value={form.address ?? ""} onChange={(v) => setForm({ ...form, address: v })} disabled={!isAdmin} />
        <Field label="Currency" value={form.currency} onChange={(v) => setForm({ ...form, currency: v })} disabled={!isAdmin} />
        <Field
          label="Low Stock Threshold"
          type="number"
          value={form.lowStockDefault}
          onChange={(v) => setForm({ ...form, lowStockDefault: Number(v) })}
          disabled={!isAdmin}
        />
        <Field
          label="Tax %"
          type="number"
          value={form.taxPercent}
          onChange={(v) => setForm({ ...form, taxPercent: Number(v) })}
          disabled={!isAdmin}
        />
        <div className="sm:col-span-2">
          <label className="block text-xs mb-1 text-gray-400">Invoice Footer</label>
          <input className="input" value={form.invoiceFooter} onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })} disabled={!isAdmin} />
        </div>
        {isAdmin && (
          <div className="sm:col-span-2 flex items-center gap-3">
            <button className="btn-primary" type="submit">
              Save Settings
            </button>
            {message && <span className="text-sm text-accent-green">{message}</span>}
          </div>
        )}
      </form>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", disabled }: any) {
  return (
    <div>
      <label className="block text-xs mb-1 text-gray-400">{label}</label>
      <input className="input" type={type} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
