// Opt-in comparison UI; no persisted setting and no shader recompilation.
export function createSkyDetailControl(system){
 const panel=document.createElement('label');
 for(const event of ['pointerdown','pointerup','mousedown','mouseup','click','keydown','keyup'])panel.addEventListener(event,e=>e.stopPropagation());
 panel.style.cssText='position:fixed;z-index:10001;left:16px;top:260px;background:#10232eed;color:white;padding:12px;border-radius:8px;font:13px system-ui';
 const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=true;
 toggle.addEventListener('change',()=>system.setSkyDetailEnabled(toggle.checked));
 panel.append(toggle,document.createTextNode(' Wave / sky lighting detail (A/B)'));
 document.body.append(panel);return ()=>panel.remove();
}
