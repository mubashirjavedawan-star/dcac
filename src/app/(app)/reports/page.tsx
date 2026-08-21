"use client";
import { useEffect, useState } from "react";

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function ReportsPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [summary, setSummary] = useState<any>(null);
  const [topSellers, setTopSellers] = useState<any>(null);

  function load() {
    const qs = new URLSearchParams();
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    fetch(`/api/reports?${qs}`).then((r) => r.json()).then(setSummary);
    fetch(`/api/reports?type=top-sellers&${qs}`).then((r) => r.json()).then(setTopSellers);
  }
  useEffect(load, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Reports</h1>

      <div className="card flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs mb-1 text-gray-400">From</label>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs mb-1 text-gray-400">To</label>
          <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button className="btn-primary" onClick={load}>
          Generate Report
        </button>
        <p className="text-xs text-gray-500">Leave blank for all-time.</p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <SCard label="Total Sales" value={fmt(summary.totalSales)} />
          <SCard label="Total Profit" value={fmt(summary.totalProfit)} />
          <SCard label="Total Expenses" value={fmt(summary.totalExpenses)} />
          <SCard label="Net Profit" value={fmt(summary.netProfit)} />
          <SCard label="Cash Sales" value={fmt(summary.cashSales)} />
          <SCard label="JazzCash Sales" value={fmt(summary.jazzCashSales)} />
          <SCard label="EasyPaisa Sales" value={fmt(summary.easyPaisaSales)} />
          <SCard label="Credit Sales" value={fmt(summary.creditSales)} />
        </div>
      )}

      {topSellers && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="card">
            <h2 className="font-medium mb-3">Top 10 Best Selling Products</h2>
            <ol className="space-y-2 text-sm">
              {topSellers.topSelling.map((p: any, i: number) => (
                <li key={p.productId} className="flex justify-between">
                  <span>
                    {i + 1}. {p.name}
                  </span>
                  <span className="text-gray-400">
                    {p.unitsSold} sold · {fmt(p.profit)} profit
                  </span>
                </li>
              ))}
              {topSellers.topSelling.length === 0 && <p className="text-gray-500">No sales in range.</p>}
            </ol>
          </div>
          <div className="card">
            <h2 className="font-medium mb-3">Least Selling Products</h2>
            <ol className="space-y-2 text-sm">
              {topSellers.leastSelling.map((p: any, i: number) => (
                <li key={p.productId} className="flex justify-between">
                  <span>
                    {i + 1}. {p.name}
                  </span>
                  <span className="text-gray-400">{p.unitsSold} sold</span>
                </li>
              ))}
              {topSellers.leastSelling.length === 0 && <p className="text-gray-500">No sales in range.</p>}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

function SCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="text-lg font-semibold mt-1">{value}</p>
    </div>
  );
}
