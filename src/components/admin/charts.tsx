"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "@/components/i18n/language-provider";

const PIE_COLORS = ["#16865D", "#A5D9BE", "#2F7E67", "#7FC6A4", "#C8E4D5", "#5B7A6B"];

type VolumeRow = { month: string; label: string; volume: number; count: number };
type SplitRow = { name: string; value: number };

function monthLabel(month: string, lang: "en" | "ur") {
  return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-PK", {
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

export function VolumeChart({ data }: { data: VolumeRow[] }) {
  const { lang } = useI18n();
  const rows = data.map((row) => ({ ...row, label: monthLabel(row.month, lang) }));
  return (
    <div className="h-64 px-2 pb-3 pt-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#1b241f" vertical={false} />
          <XAxis dataKey="label" stroke="#4b5a52" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis
            stroke="#4b5a52"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
          />
          <Tooltip
            cursor={{ fill: "rgba(22,134,93,0.06)" }}
            contentStyle={{ background: "#19231F", border: "1px solid #26332C", borderRadius: 12, fontSize: 12 }}
            formatter={(value) => `PKR ${Number(value ?? 0).toLocaleString("en-PK")}`}
          />
          <Bar dataKey="volume" fill="#16865D" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TypePieChart({ data }: { data: SplitRow[] }) {
  const { t } = useI18n();
  const rows = data.length ? data : [{ name: "No data", value: 1 }];
  return (
    <>
      <div className="h-44 px-2 pt-3">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="value"
              nameKey="name"
              innerRadius={46}
              outerRadius={66}
              paddingAngle={3}
              stroke="none"
              isAnimationActive={false}
            >
              {rows.map((_, i) => (
                <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ background: "#19231F", border: "1px solid #26332C", borderRadius: 12, fontSize: 12 }}
              formatter={(value) => `PKR ${Number(value ?? 0).toLocaleString("en-PK")}`}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-2 gap-1.5 px-4 pb-4">
        {data.map((row, i) => (
          <div key={row.name} className="flex items-center gap-1.5 text-[10px] text-white/90">
            <span className="h-2 w-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
            {t(row.name)}
          </div>
        ))}
      </div>
    </>
  );
}
