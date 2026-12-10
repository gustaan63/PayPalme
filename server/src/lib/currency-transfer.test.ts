import assert from "node:assert/strict";
import test from "node:test";
import {
  getCurrencyFractionDigits,
  getCurrencyAmountPrecisionError,
  getCurrencyTransferAmountError,
  getOneToOneRecipientAmount,
} from "./currency-transfer";

test("1:1 currency transfer rules", async (t) => {
  await t.test("preserves the numeric amount for different currencies", () => {
    const sentAmount = 100_000;
    assert.equal(getOneToOneRecipientAmount(sentAmount), sentAmount);
  });

  await t.test("requires whole units when either wallet uses JPY", () => {
    assert.equal(getCurrencyTransferAmountError(100_000, "USD", "JPY"), null);
    assert.equal(getCurrencyTransferAmountError(100_050, "USD", "JPY") !== null, true);
    assert.equal(getCurrencyTransferAmountError(100_000, "JPY", "EUR"), null);
    assert.equal(getCurrencyTransferAmountError(100_050, "JPY", "EUR") !== null, true);
  });

  await t.test("allows cents when both currencies support two decimals", () => {
    assert.equal(getCurrencyTransferAmountError(100_050, "USD", "EUR"), null);
    assert.equal(getCurrencyFractionDigits("JPY"), 0);
    assert.equal(getCurrencyFractionDigits("EUR"), 2);
    assert.equal(getCurrencyAmountPrecisionError(100_050, "EUR"), null);
    assert.notEqual(getCurrencyAmountPrecisionError(100_050, "JPY"), null);
  });
});
