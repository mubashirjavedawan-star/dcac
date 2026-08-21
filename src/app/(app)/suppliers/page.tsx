"use client";
import { useEffect, useState } from "react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", company: "", phone: "", address: "" });

  function load() {
    fetch("/api/suppliers").then((r) => r.json()).then((d) => setSuppliers(d.suppliers ?? []));
  }
  useEffect(load, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setForm({ name: "", company: "", phone: "", address: "" });
    load();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Suppliers</h1>

      <form onSubmit={submit} className="card grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input className="input" placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input" placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
        <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <button className="btn-primary" type="submit">
          Add Supplier
        </button>
      </form>

      <div className="card overflow-x-auto">
        <table className="data-table min-w-[600px]">
          <thead>
            <tr>
              <th>Name</th>
              <th>Company</th>
              <th>Total Purchased</th>
              <th>Paid</th>
              <th>Remaining Payable</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td className="text-gray-400">{s.company || "—"}</td>
                <td>{fmt(s.totalPurchased)}</td>
                <td>{fmt(s.totalPaid)}</td>
                <td className={s.totalPurchased - s.totalPaid > 0 ? "text-accent-amber font-medium" : ""}>
                  {fmt(Math.max(0, s.totalPurchased - s.totalPaid))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
