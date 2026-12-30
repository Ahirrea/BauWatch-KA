// modes.js — whom a construction site affects (A-26). Pure, browser only.
//
// The build writes what the city's text says: `verkehrsmittel` (named) and
// `modesFree` (named as free, absent when empty; also absent in a snapshot from
// before A-26). For most full closures the text names neither walking nor
// cycling, and then the closure counts: a missed one costs a detour. Filter,
// commute, statistics, card and popup all ask here, so they cannot disagree.

/**
 * Whether a site affects a mode of transport. ÖPNV goes by the text alone
 * (E4): the data does not say whether a line runs through a closed street.
 * @param {object} props properties of a site
 * @param {'fuss'|'rad'|'auto'|'oepnv'} mode
 */
export function affectsMode(props, mode) {
  if (props.verkehrsmittel?.[mode] === true) return true;
  return props.ampel === 'voll' && mode !== 'oepnv' && !props.modesFree?.includes(mode);
}

/**
 * Whether a site counts for walking or cycling only because it is a full
 * closure, while the city says nothing about that mode (E2). Never for a car:
 * a full closure stops it.
 * @param {object} props properties of a site
 * @param {string} mode
 */
export function modeUnstated(props, mode) {
  return (mode === 'fuss' || mode === 'rad') && props.verkehrsmittel?.[mode] !== true && affectsMode(props, mode);
}
