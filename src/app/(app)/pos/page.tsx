"use client";
import { useEffect, useState } from "react";

type Product = {
  id: string;
  name: string;
  barcode: string | null;
  retailPrice: number;
  wholesalePrice: number | null;
  currentStock: number;
};

type CartLine = { product: Product; quantity: number; sellingPrice: number };

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function POSPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paidAmount, setPaidAmount] = useState<number | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!query) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      fetch(`/api/products?q=${encodeURIComponent(query)}`)
        .then((r) => r.json())
        .then((d) => setResults(d.products ?? []));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  function addToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { product, quantity: 1, sellingPrice: product.retailPrice }];
    });
    setQuery("");
    setResults([]);
  }

  function updateLine(id: string, patch: Partial<CartLine>) {
    setCart((prev) => prev.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));
  }

  function removeLine(id: string) {
    setCart((prev) => prev.filter((l) => l.product.id !== id));
  }

  const subtotal = cart.reduce((s, l) => s + l.sellingPrice * l.quantity, 0);
  const grandTotal = Math.max(0, subtotal - discount);
  const effectivePaid = paidAmount === "" ? grandTotal : Number(paidAmount);

  async function completeSale() {
    if (cart.length === 0) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity, sellingPrice: l.sellingPrice })),
          discount,
          paymentMethod,
          paidAmount: effectivePaid,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(Array.isArray(data.error) ? "Invalid sale data" : data.error);
      setMessage({ type: "success", text: `Sale completed — Invoice ${data.sale.invoiceNumber}` });
      setCart([]);
      setDiscount(0);
      setPaidAmount("");
    } catch (e: any) {
      setMessage({ type: "error", text: e.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <div className="card">
          <label className="block text-xs mb-1 text-gray-400">Search product or scan barcode</label>
          <input
            className="input"
            placeholder="Type product name or barcode..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {results.length > 0 && (
            <div className="mt-2 border border-navy-700 rounded-lg divide-y divide-navy-800 max-h-64 overflow-y-auto">
              {results.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="w-full text-left px-3 py-2 hover:bg-navy-800 flex justify-between text-sm"
                >
                  <span>
                    {p.name}
                    {p.currentStock <= 0 && <span className="text-accent-red text-xs ml-2">Out of stock</span>}
                  </span>
                  <span className="text-gray-400">
                    {fmt(p.retailPrice)} · stock {p.currentStock}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card overflow-x-auto">
          <h2 className="font-medium mb-3">Cart</h2>
          {cart.length === 0 ? (
            <p className="text-gray-500 text-sm">No items yet — search above to add products.</p>
          ) : (
            <table className="data-table min-w-[500px]">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {cart.map((l) => (
                  <tr key={l.product.id}>
                    <td>{l.product.name}</td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        className="input w-16 py-1"
                        value={l.quantity}
                        onChange={(e) => updateLine(l.product.id, { quantity: Math.max(1, Number(e.target.value)) })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="input w-24 py-1"
                        value={l.sellingPrice}
                        onChange={(e) => updateLine(l.product.id, { sellingPrice: Number(e.target.value) })}
                      />
                    </td>
                    <td>{fmt(l.sellingPrice * l.quantity)}</td>
                    <td>
                      <button className="text-accent-red text-xs" onClick={() => removeLine(l.product.id)}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card h-fit space-y-3">
        <h2 className="font-medium">Checkout</h2>
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Subtotal</span>
          <span>{fmt(subtotal)}</span>
        </div>
        <div>
          <label className="block text-xs mb-1 text-gray-400">Discount (Rs.)</label>
          <input
            type="number"
            className="input"
            value={discount}
            onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
          />
        </div>
        <div className="flex justify-between text-sm font-semibold">
          <span>Grand Total</span>
          <span>{fmt(grandTotal)}</span>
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
          <label className="block text-xs mb-1 text-gray-400">Paid Amount</label>
          <input
            type="number"
            className="input"
            placeholder={String(grandTotal)}
            value={paidAmount}
            onChange={(e) => setPaidAmount(e.target.value === "" ? "" : Number(e.target.value))}
          />
          {paymentMethod === "CREDIT" && effectivePaid < grandTotal && (
            <p className="text-xs text-accent-amber mt-1">
              Remaining {fmt(grandTotal - effectivePaid)} recorded as customer credit.
            </p>
          )}
        </div>

        {message && (
          <p className={`text-sm ${message.type === "success" ? "text-accent-green" : "text-accent-red"}`}>
            {message.text}
          </p>
        )}

        <button className="btn-primary w-full" disabled={cart.length === 0 || submitting} onClick={completeSale}>
          {submitting ? "Processing..." : `Complete Sale — ${fmt(grandTotal)}`}
        </button>
      </div>
    </div>
  );
}
