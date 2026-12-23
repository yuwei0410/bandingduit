// Everything here is made up for a portfolio demo. No real bank or product is described.

export const seedBanks = [
  { slug: 'pelangi', name: 'Pelangi Demo Bank' },
  { slug: 'awan', name: 'Awan Demo Bank' },
  { slug: 'rimba', name: 'Rimba Demo Bank' },
  { slug: 'ombak', name: 'Ombak Demo Bank' },
];

function card(
  slug: string,
  name: string,
  annualFeeRm: number,
  cashbackPercent: number,
  hasTravelPerks: boolean,
  minAnnualIncomeRm: number,
  interestRatePercent: number,
  summary: string,
  perks: string[],
) {
  const bank = slug.split('-')[0]!;
  return {
    bank, slug, name, annualFeeRm, cashbackPercent, hasTravelPerks,
    minAnnualIncomeRm, interestRatePercent, summary, perks,
  };
}

export const seedCards = [
  card('pelangi-everyday', 'Pelangi Everyday', 0, 0.5, false, 24000, 18,
    'A no-fee card for daily spending, with a small cashback on everything.',
    ['No annual fee', '0.5% cashback on all spending', 'Contactless payments']),
  card('pelangi-cashback-plus', 'Pelangi Cashback Plus', 120, 5, false, 36000, 18,
    'Higher cashback for people who spend on groceries and fuel every month.',
    ['5% cashback on groceries and fuel', 'Monthly cashback statement']),
  card('pelangi-voyager', 'Pelangi Voyager', 350, 0, true, 60000, 15,
    'A travel card with lounge visits and cover for delayed flights.',
    ['4 airport lounge visits a year', 'Travel delay insurance', 'Lower overseas fees']),
  card('awan-lite', 'Awan Lite', 0, 1, false, 24000, 18,
    'A simple first card with flat cashback and no annual fee.',
    ['No annual fee', '1% cashback on all spending']),
  card('awan-dining', 'Awan Dining', 80, 4, false, 36000, 17,
    'Cashback for eating out and food delivery.',
    ['4% cashback on dining', 'Discounts at partner cafes']),
  card('awan-miles', 'Awan Miles', 250, 0, true, 48000, 15,
    'Collect air miles on your spending and redeem them for flights.',
    ['Air miles on all spending', 'Double miles overseas', '2 airport lounge visits a year']),
  card('rimba-green', 'Rimba Green', 0, 2, false, 30000, 17,
    'No-fee cashback for public transport and utility bills.',
    ['No annual fee', '2% cashback on transport and bills']),
  card('rimba-fuel', 'Rimba Fuel', 150, 8, false, 36000, 18,
    'Built for drivers who refuel often.',
    ['8% cashback on petrol', 'Roadside assistance']),
  card('rimba-explorer', 'Rimba Explorer', 500, 1, true, 100000, 15,
    'A premium travel card that also pays a little cashback.',
    ['Unlimited airport lounge visits', 'Travel insurance', '1% cashback on all spending']),
  card('ombak-starter', 'Ombak Starter', 0, 0, false, 24000, 18,
    'A basic card with no fee and no rewards, for building a payment record.',
    ['No annual fee', 'Spending alerts']),
  card('ombak-online', 'Ombak Online', 100, 3, false, 30000, 17,
    'Cashback for online shopping and subscriptions.',
    ['3% cashback on online purchases', 'Virtual card number for safer checkout']),
  card('ombak-signature', 'Ombak Signature', 800, 2, true, 150000, 15,
    'Top-tier benefits for high earners who travel.',
    ['Unlimited airport lounge visits', 'Concierge service', '2% cashback on all spending']),
];

const guide = (slug: string, title: string, summary: string, paragraphs: string[]) => ({
  slug, title, summary, body: paragraphs.join('\n\n'),
});

export const seedGuides = [
  guide('how-credit-card-interest-works', 'How credit card interest works',
    'When you pay interest, when you do not, and why the balance can grow quickly.', [
    'A credit card lets you buy now and pay later. The bank sends a statement once a month that lists what you spent and the date by which you must pay. If you pay the full amount shown by that date, you normally pay no interest on your purchases. This period is often called the interest-free period.',
    'If you pay only part of the bill, the rest carries over and the bank charges interest on it. Interest on cards is quoted as a yearly rate, but it is usually worked out day by day. A yearly rate of 18 percent is roughly 1.5 percent a month. On a balance of RM 3,000, that is about RM 45 in one month.',
    'Carrying a balance can also remove the interest-free period on new purchases, so new spending may start to attract interest from the day you make it. Cash withdrawals are treated more harshly still: there is usually a fee, and interest starts immediately.',
    'Missing the payment date can add a late charge on top of the interest, and a poor payment record can make future loans harder or more expensive to get.',
    'The simplest way to avoid all of this is to set up an automatic payment for the full statement amount, and to spend only what you already have in your account. If you cannot pay in full this month, pay as much as you can, stop using the card for new purchases, and check the product terms so you know exactly what rate applies to you.',
    'The figures on this site are made up for demonstration. For a real card, read the product disclosure sheet from the bank.',
  ]),
  guide('cashback-vs-points', 'Cashback or points: which suits you?',
    'Two kinds of rewards, and how to tell which one is worth more to you.', [
    'Cashback cards return a share of what you spend as money off your bill. A card paying 2 percent cashback gives you RM 2 for every RM 100 spent. It is easy to understand and easy to compare.',
    'Points and air miles cards give you units that you later exchange for flights, vouchers or goods. Their value depends on what you exchange them for. The same points might be worth quite a lot as a flight and very little as a kitchen appliance. Points can also expire.',
    'Before choosing, read the limits. Many cashback cards pay the headline rate only on certain categories, such as petrol or dining, and cap the amount you can earn each month. A card advertising 8 percent may pay much less on everything else. Some cards also require a minimum monthly spend before the higher rate applies.',
    'A practical method is to look at your last three months of spending, group it by category, and work out what each card would have paid you. Then subtract the annual fee. The card with the highest figure after the fee is the better deal for your habits, whatever the advertisement says.',
    'If you travel several times a year and are willing to plan around redemption rules, miles can be worth more. If you want something that works without effort, cashback is usually the safer choice. Either way, rewards are never worth paying interest for: one month of interest can cancel a year of cashback.',
  ]),
  guide('choosing-your-first-card', 'Choosing your first credit card',
    'What to check before you apply, and habits worth starting on day one.', [
    'Start with whether you qualify. In Malaysia, a main card holder generally needs to be at least 21 years old and earn at least RM 24,000 a year. Banks also look at your existing debts and repayment record, so meeting the minimum does not guarantee approval.',
    'For a first card, keep it simple. A card with no annual fee gives you time to learn without paying for benefits you may not use. Lounge visits and concierge services sound appealing, but they usually come with higher fees and higher income requirements.',
    'Next, look at where your money goes. If most of it goes on groceries and petrol, a card that rewards those categories will serve you better than a travel card. If your spending is spread out, a flat cashback rate is easier to live with.',
    'Read the charges as well as the rewards: the interest rate, late payment charge, cash withdrawal fee and overseas transaction fee. These are the costs that surprise people.',
    'Once you have the card, set up an automatic payment for the full balance, turn on spending alerts, and keep your own limit well below the one the bank gives you. Check your statement each month for charges you do not recognise, and report them quickly.',
    'Finally, avoid applying for several cards at once. Each application is recorded, and many in a short time can look like financial trouble to a lender.',
  ]),
  guide('annual-fees-and-waivers', 'Annual fees and waivers',
    'How to decide whether a card with a fee is worth keeping.', [
    'An annual fee is a yearly charge for holding a card. It can range from nothing to many hundreds of ringgit. Cards with larger fees usually offer more in return, such as higher cashback, lounge visits or insurance, but only the benefits you actually use have any value to you.',
    'Many banks waive the fee if you meet a condition, for example swiping a certain number of times a year or spending a set amount. Some waive it for the first year only. Check which applies, and put a reminder in your calendar before the second year begins.',
    'To decide whether a fee is worth it, estimate what the card gives you in a year. Add up the cashback you would realistically earn, then add the things you would otherwise have paid for yourself. Do not count a benefit at its advertised price if you would never have bought it. Compare that total with the fee, and with what a free card would have given you.',
    'For example, a card with a RM 120 fee paying 5 percent on RM 500 of groceries and petrol each month returns about RM 300 a year, or RM 180 after the fee. A free card paying 1 percent on the same spending returns about RM 60. In that case the fee pays for itself. With only RM 150 of monthly spending in those categories, it would not.',
    'If a card stops earning its fee, ask the bank about a waiver or a switch to a free card before cancelling. Pay off any balance and move automatic payments first.',
  ]),
  guide('paying-more-than-the-minimum', 'Why you should pay more than the minimum',
    'The minimum payment keeps your account in order but not your debt down.', [
    'Each statement shows a minimum payment, often around 5 percent of what you owe, with a fixed floor such as RM 50. Paying it on time avoids a late charge. It does not avoid interest.',
    'Suppose you owe RM 5,000 at a yearly rate of 18 percent. Interest in the first month is about RM 75. A 5 percent payment is RM 250, so only about RM 175 reduces what you owe. Because the minimum shrinks as the balance shrinks, your payments get smaller and the debt takes years to clear.',
    'Paying a fixed amount works far better. If you keep paying RM 250 every month on that same balance, and stop adding new purchases, it is cleared in about two years. Paying RM 500 a month clears it in under a year and costs much less in interest.',
    'If you have balances on more than one card, keep paying at least the minimum on all of them and put every spare ringgit on the one with the highest rate. When it is gone, move that money to the next.',
    'If even the minimum is out of reach, do not wait. Speak to your bank about a repayment arrangement. In Malaysia, AKPK, the Credit Counselling and Debt Management Agency set up by Bank Negara Malaysia, offers free advice to individuals who are struggling with debt. Be careful of anyone who charges a fee and promises to make debts disappear.',
  ]),
];
