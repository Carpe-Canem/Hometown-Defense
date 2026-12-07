// Latitude/longitude, Web Mercator, world metres and picture pixels.
// World metres: origin at the play-area center, x east, y south.

const R = 6378137; // Web Mercator sphere radius
const RAD = Math.PI / 180;
const IMAGERY = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage';

const mercX = (lon) => R * lon * RAD;
const mercY = (lat) => R * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));

// One square of the aerial picture for a web map: tile (x, y) at map zoom
// `zoom`, where tiles are `tilePx` pixels across. Clear where there is no coverage.
export function pictureTileUrl(x, y, zoom, tilePx) {
  const around = 2 * Math.PI * R; // Mercator metres around the world
  const side = (around * tilePx) / (256 * 2 ** zoom);
  const west = x * side - around / 2;
  const north = around / 2 - y * side;
  const bbox = [west, north - side, west + side, north].map((v) => v.toFixed(3)).join(',');
  return `${IMAGERY}?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=${tilePx},${tilePx}&format=jpgpng&f=image`;
}

export function makeFrame(center, size) {
  const k = Math.cos(center.lat * RAD); // Mercator metres to ground metres at the center
  const x0 = mercX(center.lon);
  const y0 = mercY(center.lat);
  const half = size / 2 / k;
  const bbox3857 = [x0 - half, y0 - half, x0 + half, y0 + half];

  return {
    center,
    size,
    bbox3857,
    toWorld(lat, lon) {
      return { x: (mercX(lon) - x0) * k, y: (y0 - mercY(lat)) * k };
    },
    toLatLon(x, y) {
      const X = x0 + x / k;
      const Y = y0 - y / k;
      return {
        lat: (2 * Math.atan(Math.exp(Y / R)) - Math.PI / 2) / RAD,
        lon: X / R / RAD,
      };
    },
    pictureUrl(px) {
      return `${IMAGERY}?bbox=${bbox3857.join(',')}&bboxSR=3857&imageSR=3857&size=${px},${px}&format=jpg&f=image`;
    },
    worldToPicture(x, y, px) {
      return { px: ((x + size / 2) / size) * px, py: ((y + size / 2) / size) * px };
    },
  };
}
