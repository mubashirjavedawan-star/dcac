"use client";
import { useEffect, useState } from "react";

const CATEGORIES = ["Shop Rent", "Electricity", "Internet", "Salary", "Transport", "Packaging", "Repair", "Marketing", "Other"];

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", category: CATEGORIES[0], amount: 0, paymentMethod: "CASH", description: "" });
  const [message, setMessage] = useState("");

  function load() {
    fetch("/api/expenses").then((r) => r.json()).then((d) => setExpenses(d.expenses ?? []));
  }
  useEffect(load, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ name: "", category: CATEGORIES[0], amount: 0, paymentMethod: "CASH", description: "" });
      load();
    } else {
      setMessage("Failed to save expense");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Expenses</h1>
        <a className="btn-secondary" href="/api/export?type=expenses">
          Export CSV
        </a>
      </div>

      <form onSubmit={submit} className="card grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input className="input" placeholder="Expense name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          className="input"
          type="number"
          placeholder="Amount"
          required
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
        />
        <select className="input" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
          <option value="CASH">Cash</option>
          <option value="JAZZCASH">JazzCash</option>
          <option value="EASYPAISA">EasyPaisa</option>
          <option value="BANK">Bank</option>
        </select>
        <div className="sm:col-span-2 lg:col-span-4 flex gap-3 items-center">
          <button className="btn-primary" type="submit">
            Add Expense
          </button>
          {message && <span className="text-accent-red text-sm">{message}</span>}
        </div>
      </form>

      <div className="card overflow-x-auto">
        <table className="data-table min-w-[600px]">
          <thead>
            <tr>
              <th>Name</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((ex) => (
              <tr key={ex.id}>
                <td>{ex.name}</td>
                <td className="text-gray-400">{ex.category}</td>
                <td>{fmt(ex.amount)}</td>
                <td>{ex.paymentMethod}</td>
                <td className="text-gray-400">{new Date(ex.date).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
