// Small DOM helpers shared by the game screens.
export function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}

// Quantity and schedule changes redraw their rows in the same order. Keep
// keyboard focus on the same control, even when its visible label changes.
export function rememberRowButton(list){
  const index=[...list.querySelectorAll('button')].indexOf(document.activeElement);
  return ()=>{
    if(index<0)return;
    const target=list.querySelectorAll('button')[index];
    if(!target)return;
    const next=target.disabled?target.parentElement.querySelector('button:enabled'):target;
    next?.focus({preventScroll:true});
  };
}
