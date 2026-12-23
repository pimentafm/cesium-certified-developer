export function formatDegrees(degrees: number, positive: string, negative: string): string {
  return `${Math.abs(degrees).toFixed(6)}° ${degrees >= 0 ? positive : negative}`;
}

/** Height above the WGS84 ellipsoid, in whole meters. */
export function formatAltitude(meters: number): string {
  return `${Math.round(meters) || 0} m`; // `|| 0` turns -0 into 0
}
