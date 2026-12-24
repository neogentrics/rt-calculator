'use strict';
// Tax estimates: the arithmetic on a year's figures (tax-2026.js). Estimates from what a person types, not a return.
// Every amount is a decimal.js value, rounded to the cent by the person's rounding rule where a form would write it down.
(function (root) {
  const Decimal = typeof require === 'function' ? require('decimal.js') : root.Decimal;
  const year = typeof require === 'function' ? require('./tax-2026.js') : root.TaxYear;
  const D = Decimal.clone({ precision: 40 });
  const zero = new D(0);
  const n = (text) => new D(text);
  const more = (x) => (x.gt(0) ? x : zero);

  /** The tax on a taxable income, and each bracket it reaches: { tax, rows: [{ rate, income, tax }], top }. */
  function bracketTax(status, taxable, round) {
    let floor = zero;
    let tax = zero;
    let top = zero;
    const rows = [];
    for (const [ceiling, rate] of year.brackets[status]) {
      const upper = ceiling === null ? taxable : D.min(taxable, n(ceiling));
      const inside = more(upper.minus(floor));
      if (inside.isZero()) break;
      const part = round(inside.times(rate));
      rows.push({ rate: n(rate), income: inside, tax: part });
      tax = tax.plus(part);
      top = n(rate);
      if (ceiling === null) break;
      floor = n(ceiling);
    }
    return { tax, rows, top };
  }

  /** Self-employment tax and the Additional Medicare Tax, for one person's wages and profit. */
  function selfEmployment(status, wages, profit, round) {
    const rule = year.selfEmployment;
    let earnings = more(round(profit.times(rule.share)));
    if (earnings.lt(rule.least)) earnings = zero;
    const socialSecurity = round(D.min(earnings, more(n(rule.wageBase).minus(wages))).times(rule.socialSecurity));
    const medicare = round(earnings.times(rule.medicare));
    const tax = socialSecurity.plus(medicare);
    const from = n(year.additionalMedicare.from[status]);
    const additional = round(more(wages.minus(from)).plus(more(earnings.minus(more(from.minus(wages))))).times(year.additionalMedicare.rate));
    return { earnings, socialSecurity, medicare, tax, half: round(tax.div(2)), additional };
  }

  /** A whole year's federal tax from what was typed. `from` holds decimals (or zero) and the status. */
  function yearTax(from, round) {
    const { status, wages, profit, other, adjustments, itemized, deductions, credits } = from;
    const people = status === 'mfj' ? 2 : 1;
    const older = Math.min(from.older, people);
    const blind = Math.min(from.blind, people);
    const se = selfEmployment(status, wages, profit, round);
    const income = wages.plus(profit).plus(other);
    const agi = income.minus(se.half).minus(adjustments);
    const standard = n(year.standard[status]).plus(n(year.extra[status]).times(older + blind));
    const itemizes = itemized.gt(standard);
    const deduction = itemizes ? itemized : standard;
    // Married filing separately gets no senior deduction: it needs a joint return.
    let senior = zero;
    if (older && status !== 'mfs') {
      const each = more(n(year.senior.amount).minus(more(agi.minus(year.senior.from[status])).times(year.senior.rate)));
      senior = round(each.times(older));
    }
    const beforeBusiness = more(agi.minus(deduction).minus(senior).minus(deductions));
    const business = year.business;
    let qualified = zero;
    let aboveThreshold = false;
    const earned = more(profit.minus(se.half));
    if (earned.gt(0)) {
      if (beforeBusiness.gt(business.threshold[status])) aboveThreshold = true;
      else {
        qualified = round(D.min(earned, beforeBusiness).times(business.rate));
        if (earned.gte(business.minimumFrom)) qualified = D.max(qualified, n(business.minimum));
        qualified = D.min(qualified, beforeBusiness);
      }
    }
    const taxable = beforeBusiness.minus(qualified);
    const brackets = bracketTax(status, taxable, round);
    const used = D.min(credits, brackets.tax);
    const incomeTax = brackets.tax.minus(used);
    const total = incomeTax.plus(se.tax).plus(se.additional);
    return { income, se, agi, standard, itemizes, deduction, senior, qualified, aboveThreshold, taxable, brackets, credits: used, incomeTax, total };
  }

  /** The year's estimated payments. `prior` is { tax, agi } from last year, or null. */
  function quarterly(status, total, withheld, prior, round) {
    const rule = year.estimated;
    const owed = total.minus(withheld);
    const current = round(total.times(rule.current));
    let priorShare = null;
    let higher = false;
    if (prior) {
      higher = prior.agi.gt(rule.highFrom[status]);
      priorShare = round(prior.tax.times(higher ? rule.high : rule.prior));
    }
    const fromPrior = priorShare !== null && priorShare.lt(current);
    const required = fromPrior ? priorShare : current;
    const needed = owed.gte(rule.least) && required.gt(withheld);
    const yearly = needed ? required.minus(withheld) : zero;
    const each = round(yearly.div(4));
    const payments = rule.due.map((date, i) => ({ date, amount: i < 3 ? each : yearly.minus(each.times(3)) }));
    return { owed, current, priorShare, higher, fromPrior, required, needed, yearly, payments };
  }

  /** One paycheck: what is taken from it and what is left. An employer's own tables and your W-4 can differ. */
  function paycheck({ status, gross, periods, retirement, cafeteria }, round) {
    const wages = more(gross.minus(cafeteria));                         // what Social Security and Medicare are taken from
    const taxed = more(wages.minus(retirement));                        // what income tax is withheld on
    const annualTaxable = more(taxed.times(periods).minus(year.standard[status]));
    const federal = round(bracketTax(status, annualTaxable, round).tax.div(periods));
    const annualWages = wages.times(periods);
    const socialSecurity = round(D.min(annualWages, n(year.selfEmployment.wageBase)).times(year.employee.socialSecurity).div(periods));
    const medicare = round(annualWages.times(year.employee.medicare).plus(more(annualWages.minus(year.additionalMedicare.employerFrom)).times(year.additionalMedicare.rate)).div(periods));
    const home = gross.minus(retirement).minus(cafeteria).minus(federal).minus(socialSecurity).minus(medicare);
    return { federal, socialSecurity, medicare, home, capped: annualWages.gt(year.selfEmployment.wageBase) };
  }

  const api = { year, bracketTax, selfEmployment, yearTax, quarterly, paycheck };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Tax = api;
}(this));
