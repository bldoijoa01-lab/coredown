/** 짧은 화면 움직임. 움직임 줄이기를 켠 기기에서는 건너뛴다. */
export function play(el: Element, frames: Keyframe[], duration: number): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.animate(frames, { duration, easing: 'ease-out' });
}
