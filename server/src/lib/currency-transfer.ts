const ZERO_DECIMAL_CURRENCIES = new Set(["JPY"]);

export function getCurrencyFractionDigits(currency: string) {
  return ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2;
}

export function getCurrencyAmountPrecisionError(amount: number, currency: string) {
  if (getCurrencyFractionDigits(currency) === 0 && amount % 100 !== 0) {
    return `Amounts in ${currency} must be whole numbers`;
  }
  return null;
}

export function getCurrencyTransferAmountError(
  amount: number,
  senderCurrency: string,
  recipientCurrency: string,
) {
  return (
    getCurrencyAmountPrecisionError(amount, senderCurrency) ??
    getCurrencyAmountPrecisionError(amount, recipientCurrency)
  );
}

export function getOneToOneRecipientAmount(amount: number) {
  return amount;
}

export function formatCurrencyAmount(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount / 100);
}
