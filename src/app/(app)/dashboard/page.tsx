"use client";
import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

const PERIODS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
];

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function DashboardPage() {
  const [period, setPeriod] = useState("today");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/dashboard?period=${period}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [period]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`px-3 py-1.5 rounded-lg text-sm ${
                period === p.value ? "bg-accent-blue text-white" : "bg-navy-800 text-gray-300"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading || !data ? (
        <p className="text-gray-400">Loading...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <Card label="Sales" value={fmt(data.totalSales)} color="text-accent-blue" />
            <Card label="Profit" value={fmt(data.totalProfit)} color="text-accent-green" />
            <Card label="Expenses" value={fmt(data.totalExpenses)} color="text-accent-red" />
            <Card label="Net Profit" value={fmt(data.netProfit)} color={data.netProfit >= 0 ? "text-accent-green" : "text-accent-red"} />
            <Card label="Total Products" value={data.totalProducts} />
            <Card label="Low Stock" value={data.lowStock} color={data.lowStock > 0 ? "text-accent-amber" : undefined} />
            <Card label="Receivables" value={fmt(data.totalReceivables)} color="text-accent-amber" />
            <Card label="Payables" value={fmt(data.totalPayables)} color="text-accent-amber" />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card label="Cash Balance" value={fmt(data.balances.CASH)} />
            <Card label="JazzCash Balance" value={fmt(data.balances.JAZZCASH)} />
            <Card label="EasyPaisa Balance" value={fmt(data.balances.EASYPAISA)} />
            <Card label="Bank Balance" value={fmt(data.balances.BANK)} />
          </div>

          <div className="card">
            <h2 className="font-medium mb-4">Sales &amp; Profit — Last 14 Days</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.chart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2942" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#8896b3" }} tickFormatter={(d) => d.slice(5)} />
                  <YAxis tick={{ fontSize: 10, fill: "#8896b3" }} />
                  <Tooltip contentStyle={{ background: "#161d30", border: "1px solid #1f2942" }} />
                  <Legend />
                  <Line type="monotone" dataKey="sales" stroke="#3b82f6" strokeWidth={2} dot={false} name="Sales" />
                  <Line type="monotone" dataKey="profit" stroke="#22c55e" strokeWidth={2} dot={false} name="Profit" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <h2 className="font-medium mb-4">Payment Breakdown ({PERIODS.find((p) => p.value === period)?.label})</h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {Object.entries(data.paymentBreakdown).map(([method, amount]) => (
                <div key={method} className="bg-navy-800 rounded-lg p-3 text-center">
                  <p className="text-xs text-gray-400">{method}</p>
                  <p className="font-semibold mt-1">{fmt(amount as number)}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Card({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="card">
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`text-lg font-semibold mt-1 ${color ?? ""}`}>{value}</p>
    </div>
  );
}
