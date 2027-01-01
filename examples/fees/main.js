import { fee } from "./fee.js";
const value = process.argv[2];
if (!/^\d+$/.test(value) || Number(value) > 1000000) process.exit(2);
console.log(fee(Number(value)));
