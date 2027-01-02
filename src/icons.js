const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

/** Icon and short label of each tab, by tool id. The short label has to be part of the tool's `name`. */
export default {
  lines: { short: 'Poledníky', icon: svg('<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2.5 12h19M4.2 6.5h15.6M4.2 17.5h15.6"/>') },
  place: { short: 'Místo', icon: svg('<path d="M12 22s7-6.6 7-12.5a7 7 0 0 0-14 0C5 15.400 12 22 12 22z"/><circle cx="12" cy="9.500" r="2.600"/>') },
  time: { short: 'Čas', icon: svg('<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l4 2.500"/>') },
  records: { short: 'Rekordy', icon: svg('<path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3.500c0 3.500 1.500 5 4 5M17 5h3.500c0 3.500-1.500 5-4 5M12 14v4M7.500 21h9M9 21l.5-3h5l.5 3"/>') },
  space: { short: 'Vesmír', icon: svg('<circle cx="12" cy="12" r="4.2"/><ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-25 12 12)"/><circle cx="19.5" cy="4.500" r="1.300"/>') },
  tasks: { short: 'Úlohy', icon: svg('<rect x="4.500" y="4" width="15" height="17.500" rx="2"/><path d="M9 4V2.500h6V4M8 10l1.500 1.500L12 9M14 11h2.500M8 16l1.500 1.500L12 15M14 17h2.500"/>') },
}
