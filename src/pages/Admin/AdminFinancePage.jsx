import { useOutletContext } from "react-router-dom";
import OutstandingClientBalances from "../../components/admin/OutstandingClientBalances";
import { formatInvoiceMoneyMinor } from "../../utils/invoiceMoney";

export default function AdminFinancePage() {
  const { balances } = useOutletContext();
  const { currentData: overview, isFetching, isError, error, refetch } = balances;
  const money = (amount) => formatInvoiceMoneyMinor(
    amount, overview?.currency || "AED", overview?.minorUnitFactor || 100,
    { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  );

  return (
    <OutstandingClientBalances
      overview={overview}
      isFetching={isFetching}
      isError={isError}
      errorMessage={error?.data?.message || error?.error || "Could not load balances."}
      onRefresh={refetch}
      money={money}
    />
  );
}
