"use client";
import { useEffect, useState } from "react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paidAmount, setPaidAmount] = useState(0);
  const [message, setMessage] = useState("");

  function load() {
    fetch("/api/purchases").then((r) => r.json()).then((d) => setPurchases(d.purchases ?? []));
    fetch("/api/suppliers").then((r) => r.json()).then((d) => setSuppliers(d.suppliers ?? []));
    fetch("/api/products").then((r) => r.json()).then((d) => setProducts(d.products ?? []));
  }
  useEffect(load, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const totalCost = quantity * purchasePrice;
    const res = await fetch("/api/purchases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId,
        items: [{ productId, quantity, purchasePrice }],
        paymentMethod,
        paidAmount: paidAmount || totalCost,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(typeof data.error === "string" ? data.error : "Failed");
      return;
    }
    setMessage(`Purchase recorded — ${data.purchase.invoiceNumber}`);
    setQuantity(1);
    setPurchasePrice(0);
    setPaidAmount(0);
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Purchases</h1>
        <a className="btn-secondary" href="/api/export?type=purchases">
          Export CSV
        </a>
      </div>

      <form onSubmit={submit} className="card grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs mb-1 text-gray-400">Supplier</label>
          <select className="input" required value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Select supplier</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs mb-1 text-gray-400">Product</label>
          <select
            className="input"
            required
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              const p = products.find((x) => x.id === e.target.value);
              if (p) setPurchasePrice(p.purchasePrice);
            }}
          >
            <option value="">Select product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs mb-1 text-gray-400">Quantity</label>
          <input className="input" type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
        </div>
        <div>
          <label className="block text-xs mb-1 text-gray-400">Purchase Price / Unit</label>
          <input className="input" type="number" value={purchasePrice} onChange={(e) => setPurchasePrice(Number(e.target.value))} />
        </div>
        <div>
          <label className="block text-xs mb-1 text-gray-400">Payment Method</label>
          <select className="input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
            <option value="CASH">Cash</option>
            <option value="JAZZCASH">JazzCash</option>
            <option value="EASYPAISA">EasyPaisa</option>
            <option value="BANK">Bank</option>
            <option value="CREDIT">Credit</option>
          </select>
        </div>
        <div>
          <label className="block text-xs mb-1 text-gray-400">Paid Amount (blank = full)</label>
          <input className="input" type="number" value={paidAmount} onChange={(e) => setPaidAmount(Number(e.target.value))} />
        </div>
        <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-3">
          <button className="btn-primary" type="submit">
            Record Purchase (Total: {fmt(quantity * purchasePrice)})
          </button>
          {message && <span className="text-sm text-accent-green">{message}</span>}
        </div>
      </form>

      <div className="card overflow-x-auto">
        <table className="data-table min-w-[700px]">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Supplier</th>
              <th>Items</th>
              <th>Total</th>
              <th>Paid</th>
              <th>Remaining</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id}>
                <td>{p.invoiceNumber}</td>
                <td>{p.supplier?.name}</td>
                <td>{p.items.map((i: any) => `${i.product.name} x${i.quantity}`).join(", ")}</td>
                <td>{fmt(p.totalCost)}</td>
                <td>{fmt(p.paidAmount)}</td>
                <td className={p.remainingAmount > 0 ? "text-accent-amber" : ""}>{fmt(p.remainingAmount)}</td>
                <td className="text-gray-400">{new Date(p.purchaseDate).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
