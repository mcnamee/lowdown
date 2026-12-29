export interface LaunchScreen {
  /** Portrait size in points, as CSS device-width and device-height report it. */
  width: number;
  height: number;
  scale: number;
  phones: string;
}

/**
 * Every iPhone screen that can run iOS 16.4 or later, the oldest version the build supports. iOS
 * shows a launch image only when one matches the screen exactly. After adding a size, run
 * `npm run build && npm run launch-images`, then build again.
 */
export const launchScreens: LaunchScreen[] = [
  { width: 375, height: 667, scale: 2, phones: '8, SE (2nd and 3rd generation)' },
  { width: 414, height: 736, scale: 3, phones: '8 Plus' },
  { width: 375, height: 812, scale: 3, phones: 'X, XS, 11 Pro, 12 mini, 13 mini' },
  { width: 414, height: 896, scale: 2, phones: 'XR, 11' },
  { width: 414, height: 896, scale: 3, phones: 'XS Max, 11 Pro Max' },
  { width: 390, height: 844, scale: 3, phones: '12, 12 Pro, 13, 13 Pro, 14, 16e, 17e' },
  { width: 428, height: 926, scale: 3, phones: '12 Pro Max, 13 Pro Max, 14 Plus' },
  { width: 393, height: 852, scale: 3, phones: '14 Pro, 15, 15 Pro, 16' },
  { width: 430, height: 932, scale: 3, phones: '14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus' },
  { width: 402, height: 874, scale: 3, phones: '16 Pro, 17, 17 Pro, 18 Pro' },
  { width: 440, height: 956, scale: 3, phones: '16 Pro Max, 17 Pro Max, 18 Pro Max' },
  { width: 420, height: 912, scale: 3, phones: 'Air' },
  { width: 466, height: 678, scale: 3, phones: 'Duo, closed' },
  { width: 669, height: 951, scale: 3, phones: 'Duo, open' },
];

/** iOS keeps its own copy of these, so they stay out of the offline download. */
export const LAUNCH_FOLDER = 'launch/';

export const launchImage = (s: LaunchScreen): string => `${LAUNCH_FOLDER}${s.width * s.scale}x${s.height * s.scale}.png`;

export const launchMedia = (s: LaunchScreen): string =>
  `(device-width: ${s.width}px) and (device-height: ${s.height}px) and (-webkit-device-pixel-ratio: ${s.scale}) and (orientation: portrait)`;
