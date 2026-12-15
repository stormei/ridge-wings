for(const comparison of document.querySelectorAll('[data-comparison]')){
 const input=comparison.querySelector('input'),output=comparison.querySelector('output');
 comparison.classList.add('is-enhanced');
 const update=()=>{comparison.style.setProperty('--split',`${input.value}%`);output.value=`${input.value}% before / ${100-Number(input.value)}% after`;};
 input.addEventListener('input',update);update();
}
