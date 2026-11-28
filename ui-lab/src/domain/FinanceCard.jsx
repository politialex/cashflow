import { useContext } from "react";
import { PrivacyMode } from "../ui/preferences";
import { formatMoney, moneyTone } from "../ui/format.js";
export function MoneyValue({ value, privacy = false, animate = false }) {
  const globalPrivacy = useContext(PrivacyMode);
  if (globalPrivacy || privacy)
    return (
      <span
        role="img"
        className="cf-money cf-private"
        aria-label="Importo nascosto"
      >
        ••••••
      </span>
    );
  return (
    <span
      key={animate ? String(value) : "value"}
      className={"cf-money " + (animate ? "cf-value-change" : "")}
      data-tone={moneyTone(value)}
    >
      {formatMoney(value)}
    </span>
  );
}
export function FinanceCard({
  name,
  kind = "bank",
  value,
  privacy = false,
  selected = false,
  onSelect,
}) {
  return (
    <button
      type="button"
      className="cf-finance-card cf-action"
      data-kind={kind}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="cf-card-label">{name}</span>
      <MoneyValue value={value} privacy={privacy} animate />
      <span className="cf-card-caption">
        {{
          bank: "Conto",
          source: "Entrata",
          expense: "Spesa",
          deposit: "Deposito",
          investment: "Investimento",
          savings: "Risparmio",
        }[kind] || "Elemento"}
      </span>
    </button>
  );
}
