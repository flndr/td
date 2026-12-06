// THE SWITCH between the tower game and the machine game (the mastery rework, stage 2).
// The machine game runs when the shell starts in machine mode: by default in dev and QA builds (VITE_QA=1),
// and behind `?machines=1` in every other build; `?machines=0` turns it off wherever it is on by default.
// Machine mode always runs the mastery clock (the world starts in the Industrial Age). To throw the switch for
// good, make `machinesByDefault` return true.
export function machinesByDefault(): boolean {
  return !!(import.meta.env.DEV || import.meta.env.VITE_QA);
}

export function machineModeWanted(): boolean {
  let want = machinesByDefault();
  try {
    const q = new URLSearchParams(location.search).get('machines');
    if (q === '1' || q === 'true') want = true;
    else if (q === '0' || q === 'false') want = false;
  } catch { /* no location: the default */ }
  return want;
}
