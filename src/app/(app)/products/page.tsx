"use client";
import { useEffect, useState } from "react";

type Product = {
  id: string;
  name: string;
  barcode: string | null;
  brand: string | null;
  purchasePrice: number;
  retailPrice: number;
  wholesalePrice: number | null;
  currentStock: number;
  minStock: number;
  unit: string;
};

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

const emptyForm = {
  name: "",
  barcode: "",
  brand: "",
  purchasePrice: 0,
  retailPrice: 0,
  wholesalePrice: 0,
  currentStock: 0,
  minStock: 5,
  unit: "pcs",
};

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  function load(query = "") {
    fetch(`/api/products${query ? `?q=${encodeURIComponent(query)}` : ""}`)
      .then((r) => r.json())
      .then((d) => setProducts(d.products ?? []));
  }

  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        barcode: form.barcode || undefined,
        brand: form.brand || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Failed to save product");
      return;
    }
    setShowForm(false);
    setForm(emptyForm);
    load(q);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Products</h1>
        <div className="flex gap-2">
          <a className="btn-secondary" href="/api/export?type=products">
            Export CSV
          </a>
          <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
            {showForm ? "Cancel" : "+ Add Product"}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={submit} className="card grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Field label="Name" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <Field label="Barcode" value={form.barcode} onChange={(v) => setForm({ ...form, barcode: v })} />
          <Field label="Brand" value={form.brand} onChange={(v) => setForm({ ...form, brand: v })} />
          <Field
            label="Purchase Price"
            type="number"
            required
            value={form.purchasePrice}
            onChange={(v) => setForm({ ...form, purchasePrice: Number(v) })}
          />
          <Field
            label="Retail Price"
            type="number"
            required
            value={form.retailPrice}
            onChange={(v) => setForm({ ...form, retailPrice: Number(v) })}
          />
          <Field
            label="Wholesale Price"
            type="number"
            value={form.wholesalePrice}
            onChange={(v) => setForm({ ...form, wholesalePrice: Number(v) })}
          />
          <Field
            label="Opening Stock"
            type="number"
            value={form.currentStock}
            onChange={(v) => setForm({ ...form, currentStock: Number(v) })}
          />
          <Field
            label="Low Stock Alert"
            type="number"
            value={form.minStock}
            onChange={(v) => setForm({ ...form, minStock: Number(v) })}
          />
          <Field label="Unit" value={form.unit} onChange={(v) => setForm({ ...form, unit: v })} />
          <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-3">
            <button className="btn-primary" type="submit">
              Save Product
            </button>
            {error && <span className="text-accent-red text-sm">{error}</span>}
          </div>
        </form>
      )}

      <div className="card">
        <input className="input mb-3" placeholder="Search by name, barcode, brand..." value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="overflow-x-auto">
          <table className="data-table min-w-[700px]">
            <thead>
              <tr>
                <th>Name</th>
                <th>Barcode</th>
                <th>Purchase</th>
                <th>Retail</th>
                <th>Wholesale</th>
                <th>Stock</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.name}
                    {p.brand && <span className="text-gray-500 text-xs"> · {p.brand}</span>}
                  </td>
                  <td className="text-gray-400">{p.barcode ?? "—"}</td>
                  <td>{fmt(p.purchasePrice)}</td>
                  <td>{fmt(p.retailPrice)}</td>
                  <td>{p.wholesalePrice ? fmt(p.wholesalePrice) : "—"}</td>
                  <td className={p.currentStock <= p.minStock ? "text-accent-amber font-medium" : ""}>
                    {p.currentStock} {p.unit}
                    {p.currentStock <= p.minStock && " ⚠"}
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500 py-6">
                    No products found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required,
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs mb-1 text-gray-400">
        {label}
        {required && " *"}
      </label>
      <input
        className="input"
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
