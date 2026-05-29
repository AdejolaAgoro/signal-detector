// script.js
// ------------------- SIMULATION TOWERS (global coverage anchors) ------------------
const CELL_TOWERS = [
  {
    name: "NYC Metro Tower",
    lat: 40.7128,
    lng: -74.006,
    region: "North America",
  },
  {
    name: "London Central Tower",
    lat: 51.5074,
    lng: -0.1278,
    region: "Europe",
  },
  {
    name: "Tokyo Core Tower",
    lat: 35.6895,
    lng: 139.6917,
    region: "Asia Pacific",
  },
];

// Network-specific parameters: maxSignal (dBm at ideal 0km) | minSignal (-110 dBm) | effective max range (km)
const NETWORK_PROFILES = {
  "5G": { maxDbm: -45, minDbm: -110, maxRangeKm: 2.8, displayName: "5G Ultra" },
  "4G": { maxDbm: -55, minDbm: -110, maxRangeKm: 6.0, displayName: "4G LTE" },
  "3G": { maxDbm: -65, minDbm: -110, maxRangeKm: 10.0, displayName: "3G" },
  "2G": { maxDbm: -75, minDbm: -110, maxRangeKm: 18.0, displayName: "2G" },
};

// ---- haversine distance (km) ----
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Find nearest tower & distance
function findNearestTower(lat, lng) {
  let minDist = Infinity;
  let nearest = null;
  for (const tower of CELL_TOWERS) {
    const dist = haversineDistance(lat, lng, tower.lat, tower.lng);
    if (dist < minDist) {
      minDist = dist;
      nearest = tower;
    }
  }
  return { tower: nearest, distanceKm: minDist };
}

// Compute signal strength in dBm based on location and network type
function computeSignalDBM(lat, lng, networkType) {
  if (lat === undefined || lng === undefined) return -110;
  const profile = NETWORK_PROFILES[networkType];
  if (!profile) return -90;
  const { maxDbm, minDbm, maxRangeKm } = profile;

  const { distanceKm } = findNearestTower(lat, lng);
  let factor = Math.min(1.0, distanceKm / maxRangeKm);
  let dbm = maxDbm - (maxDbm - minDbm) * factor;
  // Add small environmental pseudo-randomness for realism
  const seed = (Math.sin(lat * 12.9898) + Math.cos(lng * 78.233)) * 43758.5453;
  const variation = (seed - Math.floor(seed)) * 2.4 - 1.2;
  dbm += variation;
  dbm = Math.min(maxDbm, Math.max(minDbm, dbm));
  return Math.round(dbm * 10) / 10;
}

// Convert dBm to percentage (0-100) & quality
function getSignalStats(dbm, networkType) {
  const profile = NETWORK_PROFILES[networkType];
  if (!profile) return { percent: 50, quality: "Medium" };
  const { maxDbm, minDbm } = profile;
  let percent = ((dbm - minDbm) / (maxDbm - minDbm)) * 100;
  percent = Math.min(100, Math.max(0, percent));
  let quality = "";
  if (percent >= 70) quality = "Excellent 📶";
  else if (percent >= 45) quality = "Good 📶";
  else if (percent >= 20) quality = "Fair 📶";
  else quality = "Weak 📶";
  return { percent: Math.round(percent), quality };
}

// update signal bars UI based on percentage
function updateSignalBars(percent) {
  const bars = document.querySelectorAll("#signalBarsContainer .signal-bar");
  const activeCount = Math.min(5, Math.max(0, Math.ceil(percent / 20)));
  bars.forEach((bar, idx) => {
    bar.classList.remove("active", "medium", "weak");
    if (idx < activeCount) {
      bar.classList.add("active");
      const height = 8 + idx * 2;
      bar.style.height = `${Math.min(24, height)}px`;
      if (percent < 40 && idx >= 2) {
        bar.style.background = "linear-gradient(180deg, #e4684b, #c53a1f)";
        bar.classList.add("weak");
      } else if (percent < 70 && idx >= 3) {
        bar.style.background = "linear-gradient(180deg, #f4b942, #e09d1e)";
        bar.classList.add("medium");
      } else {
        bar.style.background = "linear-gradient(180deg, #2bce6e, #14a34e)";
      }
    } else {
      bar.style.background = "#cbd5e1";
      bar.style.height = "6px";
    }
  });
}

// Master UI update
let currentLat = 40.7128;
let currentLng = -74.006;
let mapMarker = null;
let mapInstance = null;

function refreshSignalAndUI() {
  const networkSelect = document.getElementById("networkSelect");
  const networkType = networkSelect.value;
  if (currentLat === undefined || currentLng === undefined) return;

  const dbm = computeSignalDBM(currentLat, currentLng, networkType);
  const { percent, quality } = getSignalStats(dbm, networkType);

  document.getElementById("signalPercent").innerHTML = `${percent}%`;
  document.getElementById("signalDBM").innerHTML = `${dbm} dBm`;
  document.getElementById("qualityTag").innerHTML = quality;
  updateSignalBars(percent);

  const { tower, distanceKm } = findNearestTower(currentLat, currentLng);
  if (tower) {
    document.getElementById("towerInfo").innerHTML =
      `📡 Nearest: ${tower.name} (${tower.region}) · ${distanceKm.toFixed(2)} km away · ${networkType} path loss applied`;
  } else {
    document.getElementById("towerInfo").innerHTML =
      `📡 No tower data — simulation active`;
  }
  document.getElementById("coordDisplay").innerHTML =
    `Lat: ${currentLat.toFixed(5)}, Lng: ${currentLng.toFixed(5)}`;
}

function setLocation(lat, lng, updateMapView = true) {
  currentLat = lat;
  currentLng = lng;
  if (mapInstance && updateMapView) {
    if (mapMarker) {
      mapMarker.setLatLng([lat, lng]);
    } else {
      mapMarker = L.marker([lat, lng], { draggable: false }).addTo(mapInstance);
    }
    mapInstance.setView([lat, lng], Math.max(6, mapInstance.getZoom()));
  }
  refreshSignalAndUI();
}

// Initialize Leaflet map and event handlers
function initMap() {
  const mapElement = document.getElementById("signalMap");
  mapInstance = L.map(mapElement).setView([40.7128, -74.006], 5);
  L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CartoDB',
      subdomains: "abcd",
      maxZoom: 19,
      minZoom: 2,
    },
  ).addTo(mapInstance);

  // Click on map -> update location
  mapInstance.on("click", (e) => {
    setLocation(e.latlng.lat, e.latlng.lng, true);
  });

  // initial marker
  mapMarker = L.marker([currentLat, currentLng], { draggable: false }).addTo(
    mapInstance,
  );

  // Add tower markers for reference (optional but adds clarity)
  for (const tower of CELL_TOWERS) {
    L.circleMarker([tower.lat, tower.lng], {
      radius: 6,
      color: "#ff6b4a",
      weight: 2,
      fillColor: "#ff8c66",
      fillOpacity: 0.7,
    })
      .addTo(mapInstance)
      .bindPopup(`📡 ${tower.name}<br>Reference tower`);
  }
}

// Setup event listeners
document.addEventListener("DOMContentLoaded", () => {
  initMap();
  refreshSignalAndUI();

  const networkSelect = document.getElementById("networkSelect");
  networkSelect.addEventListener("change", () => refreshSignalAndUI());

  const geolocateBtn = document.getElementById("geolocateBtn");
  if (geolocateBtn) {
    geolocateBtn.addEventListener("click", () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            setLocation(
              position.coords.latitude,
              position.coords.longitude,
              true,
            );
          },
          (err) => {
            alert("Unable to retrieve location: " + err.message);
          },
        );
      } else {
        alert("Geolocation not supported by this browser.");
      }
    });
  }
});
