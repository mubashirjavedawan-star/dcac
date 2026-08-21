"use client";
import { useEffect, useState } from "react";

const ACCOUNTS = ["CASH", "JAZZCASH", "EASYPAISA", "BANK"];

function fmt(n: number) {
  return "Rs. " + Math.round(n).toLocaleString();
}

export default function LedgersPage() {
  const [account, setAccount] = useState("CASH");
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/ledgers?account=${account}`)
      .then((r) => r.json())
      .then(setData);
  }, [account]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Cash &amp; Account Ledgers</h1>
      <div className="flex gap-2 flex-wrap">
        {ACCOUNTS.map((a) => (
          <button
            key={a}
            onClick={() => setAccount(a)}
            className={`px-3 py-1.5 rounded-lg text-sm ${account === a ? "bg-accent-blue text-white" : "bg-navy-800 text-gray-300"}`}
          >
            {a}
          </button>
        ))}
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div className="card">
              <p className="text-xs text-gray-400">Opening Balance</p>
              <p className="text-lg font-semibold mt-1">{fmt(data.opening)}</p>
            </div>
            <div className="card">
              <p className="text-xs text-gray-400">Current Balance</p>
              <p className="text-lg font-semibold mt-1 text-accent-green">{fmt(data.balance)}</p>
            </div>
          </div>

          <div className="card overflow-x-auto">
            <table className="data-table min-w-[500px]">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Note</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e: any) => (
                  <tr key={e.id}>
                    <td className="text-gray-400">{new Date(e.createdAt).toLocaleString()}</td>
                    <td>{e.type}</td>
                    <td className="text-gray-400">{e.note}</td>
                    <td className={e.amount >= 0 ? "text-accent-green" : "text-accent-red"}>
                      {e.amount >= 0 ? "+" : ""}
                      {fmt(e.amount)}
                    </td>
                  </tr>
                ))}
                {data.entries.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center text-gray-500 py-6">
                      No transactions yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
