export const BALLAST_STORAGE_KEY='flightline-ls8-loading-v1';
export function cleanBallastLoading(value={}) {
 const number=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
 const tail=Math.min(12,number(value?.tail));
 return {wing:Math.min(190,172-tail,number(value?.wing)),tail};
}
export function loadBallastLoading(){try{return cleanBallastLoading(JSON.parse(localStorage.getItem(BALLAST_STORAGE_KEY)||'{}'));}catch{return cleanBallastLoading();}}
export function saveBallastLoading(value){const loading=cleanBallastLoading(value);localStorage.setItem(BALLAST_STORAGE_KEY,JSON.stringify(loading));return loading;}

export function createLoadingMenu(host){
 host.className='aircraft-loading';
 host.innerHTML='<h2>Loading</h2><p>LS8 water ballast · applies at the next launch or reset.</p><label>Wing water <output data-wing-value></output><input aria-label="Wing water in litres" data-wing type="range" min="0" max="172" step="1"></label><label>Tail water <output data-tail-value></output><input aria-label="Tail water in litres" data-tail type="range" min="0" max="12" step="0.1"></label><p data-mass></p><small>Simulated dry mass: 353 kg. Maximum launch mass: 525 kg. Tail water changes the centre of gravity. Pilot weight is not adjustable.</small><p data-message role="status"></p>';
 const wing=host.querySelector('[data-wing]'),tail=host.querySelector('[data-tail]');
 function render(value){wing.max=String(Math.floor(172-value.tail));wing.value=value.wing;tail.value=value.tail;host.querySelector('[data-wing-value]').textContent=`${value.wing.toFixed(0)} L`;host.querySelector('[data-tail-value]').textContent=`${value.tail.toFixed(1)} L`;host.querySelector('[data-mass]').textContent=`Launch mass: ${(353+value.wing+value.tail).toFixed(1)} / 525 kg`;}
 function update(){const value=cleanBallastLoading({wing:+wing.value,tail:+tail.value});render(value);try{saveBallastLoading(value);host.querySelector('[data-message]').textContent='Loading saved.';}catch{host.querySelector('[data-message]').textContent='Could not save loading. Browser storage is unavailable.';}}
 wing.oninput=tail.oninput=update;
 render(loadBallastLoading());
}
