// Weight is measured in grams. Prices are in cents.
const value = process.argv[2];
if (!/^[0-9]+$/.test(value)) process.exit(2);
const grams = Number(value);
if (grams < 1 || grams > 30000) process.exit(2);
const cents = 450 + 125 * Math.floor((grams - 1) / 500);
console.log(JSON.stringify({ grams, cents }));
