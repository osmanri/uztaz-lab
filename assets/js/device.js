// Which half of a transfer this device is. A phone sends, a computer receives, so each sees only its own button.
// Tablets and touch boards can be either: `sure` is false for them and the page offers a quiet switch.
export function device(){
  const touch=matchMedia('(pointer:coarse)').matches;
  const phone=touch&&Math.min(screen.width,screen.height)<700;
  return {phone,sure:phone||!touch};
}
