import Report from "../components/Report";

export default function ReportsPage({
  sales,
  fromDate,
  toDate,
  setFromDate,
  setToDate,
  onDeleteSale
}) {
  return (
    <Report
      sales={sales}
      fromDate={fromDate}
      toDate={toDate}
      setFromDate={setFromDate}
      setToDate={setToDate}
      onDeleteSale={onDeleteSale}
    />
  );
}
