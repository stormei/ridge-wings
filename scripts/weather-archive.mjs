import {createWeatherCache} from '../src/server/weather/cache.js';
const date=process.argv[2];
if(!date)throw Error('Usage: npm run weather:archive -- YYYY-MM-DD');
await createWeatherCache().archive(date);
console.log('Prepared MET Norway snapshot for',date);
