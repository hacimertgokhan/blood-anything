export const fee = (cents) => Math.min(500, Math.floor(cents / 20));
