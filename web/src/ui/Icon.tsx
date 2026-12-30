const paths = {
  brand: 'M18.3 5.7A9 9 0 1 0 21 12M15.1 8.9A4.4 4.4 0 1 0 16.4 12M12 12h.01',
  download: 'M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4',
  play: 'M8 5v14l11-7z',
  pause: 'M9 5v14m6-14v14',
  restart: 'M4 11a8 8 0 1 1 2 6m-2-6V5m0 6h6',
  step: 'M6 6v12l9-6zm12 0v12',
  sliders: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  layers: 'm12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5',
  chevron: 'm7 10 5 5 5-5',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M18 6 6 18',
  lock: 'M8 10V7a4 4 0 1 1 8 0v3m2 0H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zm-6 5v2',
  unlock: 'M8 10V7a4 4 0 0 1 7.5-2M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
  shuffle: 'M4 6h2c6 0 6 12 12 12h2m-4-4 4 4-4 4M4 18h2c1.6 0 2.7-.8 3.7-2m4.6-8c1-.9 2.1-2 3.7-2h2m-4-4 4 4-4 4',
  clock: 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  crop: 'M9 3H4v5m11-5h5v5m0 8v5h-5m-6 0H4v-5',
  sun: 'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.5 15A8.8 8.8 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z',
  screen: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  volume: 'M11 5 6 9H3v6h3l5 4zm4.5 3.5a5 5 0 0 1 0 7m2.8-9.8a9 9 0 0 1 0 12.6',
  volumeOff: 'M11 5 6 9H3v6h3l5 4zm4.5 2.5 5 5m0-5-5 5',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'pause' ? 3 : 1.8}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} fill={name === 'play' ? 'currentColor' : undefined} />
  </svg>;
}
