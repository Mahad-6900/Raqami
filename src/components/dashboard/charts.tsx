"use client";

import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "@/components/i18n/language-provider";
import { formatPKR } from "@/lib/utils";

const PIE_COLORS = ["#16865D", "#A5D9BE", "#2F7E67", "#7FC6A4", "#C8E4D5"];

type Monthly = { month: string; label: string; income: number; expense: number };
type Category = { name: string; value: number };

function monthLabel(month: string, lang: "en" | "ur") {
  const date = new Date(`${month}-01T00:00:00Z`);
  return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-PK", {
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function CashFlowChart({ data }: { data: Monthly[] }) {
  const { lang, t } = useI18n();
  const rows = data.map((row) => ({ ...row, label: monthLabel(row.month, lang) }));
  return (
    <div className="h-60 px-1 pb-3 pt-4">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16865D" stopOpacity={0.5} />
              <stop offset="100%" stopColor="#16865D" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9AA9A1" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#9AA9A1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="label" stroke="#4b5a52" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis
            stroke="#4b5a52"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
          />
          <Tooltip
            contentStyle={{
              background: "#19231F",
              border: "1px solid #26332C",
              borderRadius: 12,
              fontSize: 12,
            }}
            labelStyle={{ color: "#A5D9BE" }}
            formatter={(value) => `PKR ${Number(value ?? 0).toLocaleString("en-PK")}`}
          />
          <Area
            type="monotone"
            dataKey="income"
            name={t("Income")}
            stroke="#16865D"
            strokeWidth={2}
            fill="url(#incomeGrad)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="expense"
            name={t("Expense")}
            stroke="#9AA9A1"
            strokeWidth={1.6}
            fill="url(#expenseGrad)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SpendingSplitChart({ data }: { data: Category[] }) {
  const { t } = useI18n();
  const rows = data.length ? data : [{ name: "No spending yet", value: 1 }];
  return (
    <div className="flex flex-col items-center gap-2 px-4 pb-5 pt-2">
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={74}
              paddingAngle={3}
              stroke="none"
              isAnimationActive={false}
            >
              {rows.map((_, i) => (
                <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: "#19231F",
                border: "1px solid #26332C",
                borderRadius: 12,
                fontSize: 12,
              }}
              formatter={(value) => `PKR ${Number(value ?? 0).toLocaleString("en-PK")}`}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="grid w-full grid-cols-2 gap-1.5">
        {data.map((c, i) => (
          <div key={c.name} className="flex items-center gap-1.5 text-[11px] text-white/90">
            <span className="h-2 w-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
            <span className="truncate">{t(c.name)}</span>
            <span className="ms-auto text-white/85">{formatPKR(c.value * 100, { compact: true })}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
