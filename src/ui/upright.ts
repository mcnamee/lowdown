/** Only a phone on its side is this short. */
const SIDEWAYS = '(orientation: landscape) and (max-height: 500px)';

/**
 * iPhone turns the page with the phone, and a web app can't stop it. So turn the screen back. The
 * styles for `data-turned` do the work. This only says which way the phone went.
 */
export function keepUpright(): void {
  const look = () => {
    // 90 when the top of the phone points left, and -90 or 270 when it points right.
    const angle = (window as { orientation?: number }).orientation ?? screen.orientation?.angle ?? 0;
    const turned = !matchMedia(SIDEWAYS).matches || angle % 180 === 0 ? null : angle === 90 ? 'left' : 'right';
    if (turned) document.documentElement.dataset.turned = turned;
    else delete document.documentElement.dataset.turned;
  };
  look();
  matchMedia(SIDEWAYS).addEventListener('change', look);
  window.addEventListener('orientationchange', look);
  window.addEventListener('resize', look);
}
