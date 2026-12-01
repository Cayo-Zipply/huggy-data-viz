import { MonthSelector } from "./MonthSelector";
import type { MonthOption } from "@/hooks/useMarketingData";

interface DashboardHeaderProps {
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
  hideMonthSelector?: boolean;
  months?: MonthOption[];
  label?: string;
}

export const DashboardHeader = ({ selectedMonth, onSelectMonth, hideMonthSelector, months, label }: DashboardHeaderProps) => {
  if (hideMonthSelector) return null;
  return (
    <header className="flex items-center justify-end mb-8">
      <MonthSelector selectedMonth={selectedMonth} onSelectMonth={onSelectMonth} months={months} label={label} />
    </header>
  );
};
