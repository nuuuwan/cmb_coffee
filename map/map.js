async function loadCafes() {
  const status = document.querySelector("#count");
  status.textContent = "Loading…";
  try {
    const response = await fetch("./data/coffee.json");
    if (!response.ok) throw new Error("Directory request failed");
    return await response.json();
  } catch (error) {
    status.textContent = "Unavailable";
    document.querySelector("#directory").textContent = "Could not load the café directory. Please reload the page.";
    throw error;
  }
}
const cafes = await loadCafes();

const map = L.map("map", {
  preferCanvas: true, minZoom: 11, maxZoom: 19, zoomSnap: 0.25,
  maxBounds: [[6.72, 79.65], [7.12, 80.08]], maxBoundsViscosity: 0.85
});
map.attributionControl.setPrefix(false);
map.attributionControl.addAttribution('<a href="https://www.gisapps.nsdi.gov.lk/server/rest/services/SLNSDI/CMC/MapServer">CMC map · Sri Lanka NSDI</a>');
L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
const directory = document.querySelector("#directory");
const search = document.querySelector("#search");
const count = document.querySelector("#count");
const locations = cafes.filter(cafe => cafe.location);
const iconFrequency = new Map();
for (const cafe of locations) iconFrequency.set(cafe.icon, (iconFrequency.get(cafe.icon) || 0) + 1);
const pinOrder = [...locations].sort((a, b) =>
  Number(Boolean(b.icon_source)) - Number(Boolean(a.icon_source)) ||
  iconFrequency.get(a.icon) - iconFrequency.get(b.icon)
);
const cityBounds = L.latLngBounds(locations.map(position));
let results = cafes;
let selected = null;

function position(cafe) {
  return [cafe.location.latitude, cafe.location.longitude];
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function logo(cafe) {
  const image = element("img");
  image.src = cafe.icon;
  image.alt = "";
  return image;
}
function external(title, url) {
  const link = element("a", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}
function resetView() {
  map.fitBounds(cityBounds, { padding: [24, 26], animate: false });
}
resetView();

const reset = L.control({ position: "topright" });
reset.onAdd = () => {
  const button = element("button", "Show all cafés", "control");
  button.type = "button";
  L.DomEvent.disableClickPropagation(button);
  button.onclick = () => { search.value = ""; filterCafes(); };
  return button;
};
reset.addTo(map);

function latLngs(line) {
  return line.map(([lng, lat]) => [lat, lng]);
}
const wardLabels = [];
const roadLabels = [];
const mainWards = new Set(["Fort", "Kotahena West", "Mattakkuliya", "Dematagoda",
  "Cinnamon Gardens", "Borella South", "Kollupitiya", "Havelock Town", "Wellawatta South"]);
function drawBase() {
  const surface = { interactive: false, smoothFactor: 1 };
  if (colombo.sea) {
    L.polygon(latLngs(colombo.sea), { ...surface, stroke: false, fillColor: "#ccdeda", fillOpacity: 1 }).addTo(map);
    map.attributionControl.addAttribution('<a href="https://www.geoboundaries.org/">Coast · geoBoundaries</a>');
  }
  for (const [name, rings] of colombo.wards) {
    const polygon = L.polygon(rings.map(latLngs), { ...surface, color: "#c4c7b5", weight: 0.8,
      fillColor: "#f5f1df", fillOpacity: 1 }).addTo(map);
    wardLabels.push({ name, point: polygon.getCenter(), major: mainWards.has(name) });
  }
  for (const [water, rings] of colombo.land) {
    L.polygon(rings.map(latLngs), { ...surface, stroke: false, fillOpacity: 1,
      fillColor: water ? "#b7d3ce" : "#cfddbd" }).addTo(map);
  }
  const byName = new Map();
  for (const [name, kind, points] of colombo.streets) {
    const major = kind === "Main Road";
    const rail = kind === "Railway Line";
    const path = L.polyline(latLngs(points), { ...surface,
      color: rail ? "#9ba89c" : major ? "#ceae7d" : "#ded5bb",
      weight: major ? 2 : 1, opacity: rail ? 0.65 : 0.95, dashArray: rail ? "3 3" : null
    }).addTo(map);
    if (name && !rail) {
      const size = path.getBounds().getSouthWest().distanceTo(path.getBounds().getNorthEast());
      if (!byName.has(name) || byName.get(name).size < size) {
        byName.set(name, { name, point: path.getCenter(), major, size });
      }
    }
  }
  roadLabels.push(...Array.from(byName.values()).sort((a, b) => b.size - a.size));
}
drawBase();
map.createPane("placeLabels").style.zIndex = 420;
map.getPane("placeLabels").style.pointerEvents = "none";
const labels = L.layerGroup().addTo(map);
const pins = L.layerGroup().addTo(map);

function drawLabels() {
  labels.clearLayers();
  const zoom = map.getZoom();
  const occupied = [];
  function place(item, style) {
    if (!map.getBounds().contains(item.point)) return;
    const xy = map.latLngToContainerPoint(item.point);
    const half = item.name.length * (style === "road-label" ? 3.1 : 3.8);
    const box = L.bounds([xy.x - half - 5, xy.y - 8], [xy.x + half + 5, xy.y + 8]);
    if (occupied.some(existing => existing.intersects(box))) return;
    occupied.push(box);
    const label = element("span", item.name);
    L.marker(item.point, { pane: "placeLabels", interactive: false, keyboard: false,
      icon: L.divIcon({ className: "map-label " + style, html: label, iconAnchor: [0, 0] })
    }).addTo(labels);
  }
  if (zoom < 16) {
    if (colombo.sea) place({ name: "Indian Ocean", point: L.latLng(6.913, 79.824) }, "sea-label");
    for (const ward of wardLabels) if (ward.major || zoom >= 14.5) place(ward, "area-label");
  }
  if (zoom >= 14.5) {
    for (const road of roadLabels) if (road.major || zoom >= 16) place(road, "road-label");
  }
}
function row(cafe, compact = false) {
  const button = element("button", undefined, "entry");
  button.type = "button";
  const text = element("span");
  text.append(element("strong", cafe.name));
  if (!compact) text.append(element("small", cafe.address2));
  button.append(logo(cafe), text);
  button.onclick = () => selectCafe(cafe);
  if (selected === cafe) button.setAttribute("aria-current", "true");
  return button;
}
function renderDirectory() {
  directory.replaceChildren(...results.map(cafe => row(cafe)));
  count.textContent = results.length + " / " + cafes.length;
  if (!results.length) directory.append(element("p", "No cafés match your search.", "empty"));
}
function detail(cafe) {
  const card = element("article", undefined, "detail");
  const heading = element("div", undefined, "head");
  heading.append(logo(cafe), element("h2", cafe.name));
  card.append(heading, element("p", [cafe.address1, cafe.address2, cafe.postcode].filter(Boolean).join(", ")));
  const number = cafe["phone-number"];
  if (number) {
    const phone = element("a", number);
    phone.href = "tel:" + number;
    card.append(phone);
  }
  const links = element("nav");
  const query = encodeURIComponent(cafe.name + ", " + cafe.address1 + ", " + cafe.address2 + ", Sri Lanka");
  links.append(external("Google Maps ↗", "https://www.google.com/maps/search/?api=1&query=" + query));
  if (cafe.website) links.append(external("Website ↗", cafe.website));
  if (cafe.location) {
    links.append(external("Pin source ↗", cafe.location.source));
    if (cafe.location.precision === "building") card.append(element("p", "Pin marks the building or complex."));
  }
  card.append(links);
  return card;
}
function showPopup(point, content) {
  L.popup({ maxWidth: 285, minWidth: 175, autoPanPadding: [18, 16] })
    .setLatLng(point).setContent(content).openOn(map);
}
function selectCafe(cafe) {
  selected = cafe;
  renderDirectory();
  if (!cafe.location) {
    showPopup(map.getCenter(), detail(cafe));
    return;
  }
  map.setView(position(cafe), Math.max(map.getZoom(), 17), { animate: false });
  showPopup(position(cafe), detail(cafe));
}
function groupPopup(group) {
  if (group.cafes.length === 1) return selectCafe(group.cafes[0]);
  const panel = element("div", undefined, "group");
  panel.append(element("h2", group.cafes.length + " cafés here"));
  const list = element("div", undefined, "group-list");
  list.append(...group.cafes.map(cafe => row(cafe, true)));
  panel.append(list);
  showPopup(position(group.cafes[0]), panel);
}
function drawPins() {
  pins.clearLayers();
  const zoom = map.getZoom();
  const size = zoom >= 16 ? 37 : 29;
  const groups = [];
  const visible = new Set(results);
  for (const cafe of pinOrder) {
    if (!visible.has(cafe)) continue;
    const xy = map.project(position(cafe), zoom);
    const nearby = groups.find(group => group.xy.distanceTo(xy) < size + 5);
    if (nearby) nearby.cafes.push(cafe);
    else groups.push({ xy, cafes: [cafe] });
  }
  for (const group of groups) {
    const cafe = group.cafes[0];
    const multi = group.cafes.length > 1;
    const face = element("div");
    face.append(logo(cafe));
    if (multi) face.append(element("b", String(group.cafes.length)));
    const title = multi ? group.cafes.length + " cafés near " + cafe.name : cafe.name;
    const marker = L.marker(position(cafe), { title, alt: title,
      icon: L.divIcon({ className: "pin", html: face, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
    }).addTo(pins);
    marker.on("click", () => groupPopup(group));
  }
}
function normalized(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
}
function filterCafes() {
  const words = normalized(search.value.trim()).split(/\s+/);
  results = cafes.filter(cafe => {
    const fields = normalized([cafe.name, cafe.address1, cafe.address2, cafe.postcode].join(" "));
    return words.every(word => fields.includes(word));
  });
  selected = null;
  map.closePopup();
  renderDirectory();
  directory.scrollTop = 0;
  const mapped = results.filter(cafe => cafe.location);
  if (!search.value.trim()) resetView();
  else if (mapped.length) map.fitBounds(L.latLngBounds(mapped.map(position)), {
    padding: [25, 25], maxZoom: 17, animate: false
  });
  drawPins();
}
map.on("zoomend", drawPins);
map.on("moveend", drawLabels);
search.addEventListener("input", filterCafes);
renderDirectory();
drawLabels();
drawPins();
