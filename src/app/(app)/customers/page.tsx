"use client";
import { useEffect, useState } from "react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", phone: "", address: "", notes: "" });

  function load() {
    fetch("/api/customers").then((r) => r.json()).then((d) => setCustomers(d.customers ?? []));
  }
  useEffect(load, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setForm({ name: "", phone: "", address: "", notes: "" });
    load();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Customers</h1>

      <form onSubmit={submit} className="card grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input className="input" placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <input className="input" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <button className="btn-primary" type="submit">
          Add Customer
        </button>
      </form>

      <div className="card overflow-x-auto">
        <table className="data-table min-w-[600px]">
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Total Purchases</th>
              <th>Paid</th>
              <th>Remaining Credit</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className="text-gray-400">{c.phone || "—"}</td>
                <td>{fmt(c.totalPurchases)}</td>
                <td>{fmt(c.totalPaid)}</td>
                <td className={c.totalPurchases - c.totalPaid > 0 ? "text-accent-amber font-medium" : ""}>
                  {fmt(Math.max(0, c.totalPurchases - c.totalPaid))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
