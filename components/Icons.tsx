const P: Record<string, React.ReactNode> = {
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />, menu: <path d="M4 8h16M4 16h10" />, close: <path d="M6 6l12 12M18 6L6 18" />, tune: <path d="M4 7h9m5 0h2M4 17h2m5 0h9M15.500 4.500v5M8.500 14.500v5" />,
  feed: <path d="M7 3h10v18H7zM3 7v10M21 7v10" />, ideas: <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900V15h7v-1.100A6 6 0 0012 3z" />,
  goals: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /></>, library: <path d="M6 3h12v18l-6-5-6 5z" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.600 5.600l2.100 2.100m8.600 8.600l2.100 2.100m0-12.800l-2.100 2.100m-8.600 8.600l-2.100 2.100" /></>,
  connect: <path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4" />,
  right: <path d="M9 5l7 7-7 7" />, play: <path d="M8 5.500v13l10.500-6.500z" />, camera: <><path d="M4 8h4l1.500-3h5L16 8h4v11H4z" /><circle cx="12" cy="13" r="3.200" /></>,
  mail: <path d="M3.500 6h17v12h-17zM4 6.500l8 6.500 8-6.500" />,
  at: <><circle cx="12" cy="12" r="3.800" /><path d="M15.800 8.200V13a2.600 2.600 0 005.200 0v-1a9 9 0 10-3.500 7.100" /></>, work: <path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16" />,
  up: <path d="M7 11v9H3v-9zm0 0l4-8c1.700 0 2.700 1.200 2.400 2.900L12.800 9H19c1.300 0 2.200 1.200 1.900 2.400l-1.700 7A2 2 0 0117.300 20H7" />,
  share: <path d="M12 15V3m0 0L7.500 7.500M12 3l4.500 4.500M5 12v8h14v-8" />, open: <path d="M9 5H5v14h14v-4M13 4h7v7M20 4l-9 9" />,
  sound: <path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 010 6M19 6.500a8 8 0 010 11" />, muted: <path d="M4 9v6h4l5 4V5L8 9zM17 10l4 4m0-4l-4 4" />,
  prev: <path d="M5 15l7-7 7 7" />, next: <path d="M5 9l7 7 7-7" />, down: <path d="M6 9.500l6 6 6-6" />, star: <path d="M12 4l2.300 5.200 5.700.6-4.200 3.800 1.200 5.600L12 16.300 7 19.200l1.200-5.600L4 9.800l5.700-.6z" />,
  people: <><circle cx="9" cy="8.500" r="3.500" /><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M15.500 5.300a3.500 3.500 0 010 6.400M18 14.600c2 .8 3.200 2.700 3.500 5.400" /></>,
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />, plus: <path d="M12 5v14M5 12h14" />,
};
export function Icon({ name, fill, flip }: { name: keyof typeof P | string; fill?: boolean; flip?: boolean }) {
  return <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" style={{ fill: fill ? 'currentColor' : 'none', transform: flip ? 'rotate(180deg)' : undefined }}>{P[name]}</svg>;
}
/** Nirin, the character. A 3D render in public/nirin.webp. The model is design/nirin.frag. */
export function Avatar({ size = 36 }: { size?: number }) {
  return <img className="avatar" src="/nirin.webp" width={size} height={size} alt="" />;
}
