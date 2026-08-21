"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function SalesPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "ADMIN";
  const [sales, setSales] = useState<any[]>([]);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  function load() {
    const qs = invoiceNumber ? `?invoiceNumber=${encodeURIComponent(invoiceNumber)}` : "";
    fetch(`/api/sales${qs}`).then((r) => r.json()).then((d) => setSales(d.sales ?? []));
  }
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [invoiceNumber]);

  async function confirmVoid(id: string) {
    if (!reason.trim()) return;
    const res = await fetch(`/api/sales/${id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    if (res.ok) {
      setVoidingId(null);
      setReason("");
      load();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Sales History</h1>
        <a className="btn-secondary" href="/api/export?type=sales">
          Export CSV
        </a>
      </div>

      <input
        className="input max-w-sm"
        placeholder="Search by invoice number..."
        value={invoiceNumber}
        onChange={(e) => setInvoiceNumber(e.target.value)}
      />

      <div className="card overflow-x-auto">
        <table className="data-table min-w-[800px]">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Total</th>
              <th>Method</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sales.map((s) => (
              <tr key={s.id} className={s.status === "VOIDED" ? "opacity-50" : ""}>
                <td>{s.invoiceNumber}</td>
                <td className="text-gray-400">{new Date(s.createdAt).toLocaleString()}</td>
                <td>{s.customer?.name ?? "Walk-in"}</td>
                <td className="text-gray-400">{s.items.length} item(s)</td>
                <td>{fmt(s.grandTotal)}</td>
                <td>{s.paymentMethod}</td>
                <td>{s.status === "VOIDED" ? <span className="text-accent-red">Voided</span> : <span className="text-accent-green">Completed</span>}</td>
                <td className="space-x-2 whitespace-nowrap">
                  <Link href={`/invoice/${s.id}`} target="_blank" className="text-accent-blue text-xs">
                    Invoice
                  </Link>
                  {isAdmin && s.status !== "VOIDED" && (
                    <button className="text-accent-red text-xs" onClick={() => setVoidingId(s.id)}>
                      Void
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {sales.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-gray-500 py-6">
                  No sales found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {voidingId && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="card w-full max-w-sm">
            <h3 className="font-medium mb-2">Void Sale</h3>
            <p className="text-xs text-gray-400 mb-3">
              This restores stock and reverses the ledger entry. The original record is kept for audit history.
            </p>
            <input
              className="input mb-3"
              placeholder="Reason for voiding..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={() => confirmVoid(voidingId)} disabled={!reason.trim()}>
                Confirm Void
              </button>
              <button className="btn-secondary flex-1" onClick={() => { setVoidingId(null); setReason(""); }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
