import './flightline-brand.css';

// Decorative emblem keeps the existing wordmark's accessible name and timing.
export function addFlightlineEmblem(element,layout='inline'){
 if(!element||element.querySelector('.flightline-emblem'))return;
 const image=document.createElement('img');image.src='/flightline-glider.svg';
 image.alt='';image.setAttribute('aria-hidden','true');image.className='flightline-emblem';
 image.width=240;image.height=72;
 element.classList.add('flightline-brand',`flightline-brand-${layout}`);element.prepend(image);
}
