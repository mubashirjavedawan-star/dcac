"use client";
import { useEffect, useState } from "react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function ReturnsPage() {
  const [invoiceQuery, setInvoiceQuery] = useState("");
  const [sale, setSale] = useState<any>(null);
  const [selected, setSelected] = useState<Record<string, { quantity: number; resalable: boolean }>>({});
  const [refundMethod, setRefundMethod] = useState("CASH");
  const [reason, setReason] = useState("");
  const [returns, setReturns] = useState<any[]>([]);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function loadReturns() {
    fetch("/api/returns").then((r) => r.json()).then((d) => setReturns(d.returns ?? []));
  }
  useEffect(loadReturns, []);

  async function findSale() {
    setMessage(null);
    setSale(null);
    const res = await fetch(`/api/sales?invoiceNumber=${encodeURIComponent(invoiceQuery)}`);
    const data = await res.json();
    const match = (data.sales ?? []).find((s: any) => s.invoiceNumber === invoiceQuery.trim());
    if (!match) {
      setMessage({ type: "error", text: "No matching invoice found." });
      return;
    }
    setSale(match);
    setSelected({});
  }

  function toggleItem(saleItemId: string, maxQty: number, unitPrice: number) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[saleItemId]) {
        delete next[saleItemId];
      } else {
        next[saleItemId] = { quantity: 1, resalable: true };
      }
      return next;
    });
  }

  async function submitReturn() {
    if (!sale || Object.keys(selected).length === 0) return;
    setMessage(null);
    const items = Object.entries(selected).map(([saleItemId, sel]) => {
      const item = sale.items.find((i: any) => i.id === saleItemId);
      return {
        saleItemId,
        productId: item.productId,
        quantity: sel.quantity,
        refundAmount: sel.quantity * item.sellingPrice,
        resalable: sel.resalable,
      };
    });

    const res = await fetch("/api/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ saleId: sale.id, customerId: sale.customerId, refundMethod, reason, items }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: "error", text: typeof data.error === "string" ? data.error : "Failed to process return" });
      return;
    }
    setMessage({ type: "success", text: `Return recorded — refund ${fmt(data.return.refundAmount)}` });
    setSale(null);
    setInvoiceQuery("");
    setSelected({});
    setReason("");
    loadReturns();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Returns</h1>

      <div className="card flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs mb-1 text-gray-400">Invoice Number</label>
          <input className="input" value={invoiceQuery} onChange={(e) => setInvoiceQuery(e.target.value)} placeholder="e.g. INV-XXXXX" />
        </div>
        <button className="btn-primary" onClick={findSale}>
          Find Sale
        </button>
      </div>

      {message && (
        <p className={message.type === "success" ? "text-accent-green text-sm" : "text-accent-red text-sm"}>{message.text}</p>
      )}

      {sale && (
        <div className="card space-y-3">
          <p className="text-sm text-gray-400">
            Invoice {sale.invoiceNumber} · {sale.customer?.name ?? "Walk-in"} · {new Date(sale.createdAt).toLocaleDateString()}
          </p>
          <table className="data-table">
            <thead>
              <tr>
                <th></th>
                <th>Product</th>
                <th>Sold Qty</th>
                <th>Price</th>
                <th>Return Qty</th>
                <th>Resalable</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item: any) => (
                <tr key={item.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={!!selected[item.id]}
                      onChange={() => toggleItem(item.id, item.quantity, item.sellingPrice)}
                    />
                  </td>
                  <td>{item.product.name}</td>
                  <td>{item.quantity}</td>
                  <td>{fmt(item.sellingPrice)}</td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={item.quantity}
                      className="input w-16 py-1"
                      disabled={!selected[item.id]}
                      value={selected[item.id]?.quantity ?? 1}
                      onChange={(e) =>
                        setSelected((prev) => ({
                          ...prev,
                          [item.id]: { ...prev[item.id], quantity: Math.min(item.quantity, Math.max(1, Number(e.target.value))) },
                        }))
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      disabled={!selected[item.id]}
                      checked={selected[item.id]?.resalable ?? true}
                      onChange={(e) =>
                        setSelected((prev) => ({ ...prev, [item.id]: { ...prev[item.id], resalable: e.target.checked } }))
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1 text-gray-400">Refund Method</label>
              <select className="input" value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)}>
                <option value="CASH">Cash</option>
                <option value="JAZZCASH">JazzCash</option>
                <option value="EASYPAISA">EasyPaisa</option>
                <option value="BANK">Bank</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1 text-gray-400">Reason</label>
              <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>

          <button className="btn-primary" disabled={Object.keys(selected).length === 0} onClick={submitReturn}>
            Process Return
          </button>
        </div>
      )}

      <div className="card overflow-x-auto">
        <h2 className="font-medium mb-3">Return History</h2>
        <table className="data-table min-w-[600px]">
          <thead>
            <tr>
              <th>Date</th>
              <th>Sale Invoice</th>
              <th>Items</th>
              <th>Refund</th>
              <th>Method</th>
            </tr>
          </thead>
          <tbody>
            {returns.map((r) => (
              <tr key={r.id}>
                <td className="text-gray-400">{new Date(r.createdAt).toLocaleDateString()}</td>
                <td>{r.sale.invoiceNumber}</td>
                <td className="text-gray-400">{r.items.map((i: any) => `${i.product.name} x${i.quantity}`).join(", ")}</td>
                <td>{fmt(r.refundAmount)}</td>
                <td>{r.refundMethod}</td>
              </tr>
            ))}
            {returns.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-gray-500 py-6">
                  No returns yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
