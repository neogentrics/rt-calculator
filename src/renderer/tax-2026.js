'use strict';
// United States federal figures for tax year 2026. A year's figures are one file, never changed once the year is over
// except to correct a mistake. Read from the documents named below on 23 December 2026.
(function (root) {
  const all = (tenth, twelve, twentyTwo, twentyFour, thirtyTwo, thirtyFive) => [
    [tenth, '0.10'], [twelve, '0.12'], [twentyTwo, '0.22'], [twentyFour, '0.24'], [thirtyTwo, '0.32'], [thirtyFive, '0.35'], [null, '0.37'],
  ];
  const data = {
    year: 2026,
    checked: '2026-12-23',
    sources: [
      ['IRS Revenue Procedure 2025-32 (rate tables, standard deduction, qualified business income limit)', 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf'],
      ['IRS Form 1040-ES for 2026 (estimated tax, self-employment tax, senior deduction)', 'https://www.irs.gov/pub/irs-pdf/f1040es.pdf'],
      ['IRS Topic 751 (Social Security and Medicare rates)', 'https://www.irs.gov/taxtopics/tc751'],
      ['IRS Topic 560 (Additional Medicare Tax)', 'https://www.irs.gov/taxtopics/tc560'],
      ['IRS, qualified business income deduction', 'https://www.irs.gov/newsroom/qualified-business-income-deduction'],
      ['26 U.S.C. 151(d)(5)(C) (the 6% reduction of the senior deduction)', 'https://www.law.cornell.edu/uscode/text/26/151'],
    ],
    // Each bracket is [top of the bracket, rate]; the last has no top. Rev. Proc. 2025-32, section 4.01.
    brackets: {
      single: all('12400', '50400', '105700', '201775', '256225', '640600'),
      mfj: all('24800', '100800', '211400', '403550', '512450', '768700'),
      hoh: all('17700', '67450', '105700', '201750', '256200', '640600'),
      mfs: all('12400', '50400', '105700', '201775', '256225', '384350'),
    },
    standard: { single: '16100', mfj: '32200', hoh: '24150', mfs: '16100' },
    // For each person 65 or over, and for each who is blind.
    extra: { single: '2050', mfj: '1650', hoh: '2050', mfs: '1650' },
    senior: { amount: '6000', rate: '0.06', from: { single: '75000', mfj: '150000', hoh: '75000' } },
    selfEmployment: { share: '0.9235', socialSecurity: '0.124', medicare: '0.029', wageBase: '184500', least: '400' },
    additionalMedicare: { rate: '0.009', from: { single: '200000', mfj: '250000', hoh: '200000', mfs: '125000' }, employerFrom: '200000' },
    business: { rate: '0.20', threshold: { single: '201750', mfj: '403500', hoh: '201750', mfs: '201775' }, minimum: '400', minimumFrom: '1000' },
    employee: { socialSecurity: '0.062', medicare: '0.0145' },
    estimated: { least: '1000', current: '0.9', prior: '1', high: '1.1', highFrom: { single: '150000', mfj: '150000', hoh: '150000', mfs: '75000' }, due: ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15'] },
  };
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.TaxYear = data;
}(this));
