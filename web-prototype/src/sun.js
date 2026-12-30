// Where is the sun? Returns its compass direction (azimuth) and angle above the horizon (altitude)
// for a date, a local clock time and a place. This is the standard NOAA approximation,
// accurate to well under a degree, which is plenty for a shadow study.

const rad = Math.PI / 180;

/**
 * @param {Date} date   calendar day (only year/month/day are used)
 * @param {number} hour local clock hour in Champaign, e.g. 14.5 = 2:30 PM
 * @param {number} lat  degrees north
 * @param {number} lon  degrees east (negative in the US)
 * @returns {{azimuth:number, altitude:number}} degrees; azimuth 0 = north, 90 = east
 */
export function sunPosition(date, hour, lat, lon) {
  // Champaign is UTC-6 in winter (CST) and UTC-5 in summer (CDT).
  const utcOffset = isUsDaylightTime(date) ? -5 : -6;

  // Day of the year (1..366) and the "fractional year" angle the formulas use.
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000);
  const g = (2 * Math.PI / 365) * (day - 1 + (hour - 12) / 24);

  // Equation of time (minutes) and the sun's declination (radians): how the Earth's tilt and orbit shift the sun.
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);

  // Solar time: clock time corrected for longitude and the equation of time. Hour angle = 0 at solar noon.
  const solarMinutes = hour * 60 + eqTime + 4 * lon - 60 * utcOffset;
  const hourAngle = (solarMinutes / 4 - 180) * rad;

  const latR = lat * rad;
  const cosZenith = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(hourAngle);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith)));

  // Azimuth measured clockwise from north.
  let az = Math.atan2(Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)) / rad + 180;
  az = (az + 360) % 360;

  return { azimuth: az, altitude: 90 - zenith / rad };
}

// US daylight saving: second Sunday in March to first Sunday in November.
function isUsDaylightTime(date) {
  const y = date.getFullYear();
  const nthSunday = (month, n) => {
    const d = new Date(y, month, 1);
    return 1 + ((7 - d.getDay()) % 7) + 7 * (n - 1);
  };
  const start = new Date(y, 2, nthSunday(2, 2));
  const end = new Date(y, 10, nthSunday(10, 1));
  return date >= start && date < end;
}

/**
 * Where is the moon? Same inputs and outputs as sunPosition. Short version of the standard lunar formulas (the main
 * terms only), good to about a degree. The moon's phase needs no formula: the sky draws a ball lit from the sun's side.
 */
export function moonPosition(date, hour, lat, lon) {
  const utcOffset = isUsDaylightTime(date) ? -5 : -6;
  const d = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) + (hour - utcOffset) * 3600000) / 86400000 - 10957.5; // days since J2000
  const L = (218.316 + 13.176396 * d) * rad, M = (134.963 + 13.064993 * d) * rad, F = (93.272 + 13.22935 * d) * rad;
  const l = L + 6.289 * rad * Math.sin(M), b = 5.128 * rad * Math.sin(F), e = 23.439 * rad; // ecliptic longitude and latitude
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const decl = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const hourAngle = (280.46062 + 360.98564737 * d + lon) * rad - ra, latR = lat * rad;
  const altitude = Math.asin(Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(hourAngle));
  const az = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR));
  return { azimuth: (az / rad + 540) % 360, altitude: altitude / rad };
}
