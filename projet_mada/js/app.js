// Configuration des fichiers GeoJSON locaux
const dataPaths = {
    regions: "data/regions.json",
    districts: "data/districts.json",
    parcs: "data/parcs.json",
    primates: "data/primates.json"
};

// Variables
var map, primateLayer;
var regionsLayer, districtsLayer, parcsLayer;
var allPrimatesGeoJSON = null;
var allEspecesData = [];

// --- INITIALISATION CARTE ---

map = L.map('map').setView([-18.7669, 46.8691], 6);

// 1. Fond clair épuré (sans clé API)
var fondClair = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 16
    }
);

// 2. Fond satellite (sans clé API)
var satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 18
    }
);

fondClair.addTo(map);

L.control.layers(
    {
        "Fond clair": fondClair,
        "Satellite": satellite
    },
    null,
    { collapsed: false }
).addTo(map);

var selectFondCarte = document.getElementById('select-fond-carte');
if (selectFondCarte) {
    selectFondCarte.addEventListener('change', function(e) {
        if (e.target.value === 'satellite') {
            if (map.hasLayer(fondClair)) map.removeLayer(fondClair);
            satellite.addTo(map);
        } else {
            if (map.hasLayer(satellite)) map.removeLayer(satellite);
            fondClair.addTo(map);
        }
    });
}

// --- GESTION DES COULEURS ---

function getPrimateColor(statut) {
    if (statut === 'CR') return '#d63031';
    if (statut === 'EN') return '#e17055';
    if (statut === 'VU') return '#fdcb6e';
    if (statut === 'NT') return '#00b894';
    if (statut === 'LC') return '#0984e3';
    return '#636e72';
}

const parkColors = {
    'Parc National': '#2D6A4F',
    'Réserve Spéciale': '#40916C',
    'Réserve Naturelle Intégrale': '#74C69D',
    'Aire Protégée': '#B7E4C7',
    'default': '#95d5b2'
};

function getParkColor(type) {
    return parkColors[type] || parkColors['default'];
}

// --- CHARGEMENT DES DONNÉES LOCALES (GEOJSON) ---

// Régions
regionsLayer = L.geoJSON(null, {
    style: {
        color: '#444',
        weight: 1.5,
        fillOpacity: 0,
        interactive: false
    }
}).addTo(map);

fetch(dataPaths.regions)
    .then(r => r.json())
    .then(data => regionsLayer.addData(data))
    .catch(err => console.error("Erreur chargement regions.json :", err));

// Districts
districtsLayer = L.geoJSON(null, {
    style: {
        color: '#888',
        weight: 0.5,
        fillOpacity: 0,
        interactive: false
    }
}).addTo(map);

fetch(dataPaths.districts)
    .then(r => r.json())
    .then(data => districtsLayer.addData(data))
    .catch(err => console.error("Erreur chargement districts.json :", err));

// Test rapide d'intersection par emprise (bounding box) entre une aire protégée et une espèce
function intersectsBounds(parkLayer, primateFeature) {
    if (!parkLayer.getBounds || !parkLayer.getBounds().isValid()) return false;
    const parkBounds = parkLayer.getBounds();
    const tempLayer = L.geoJSON(primateFeature);
    if (!tempLayer.getBounds().isValid()) return false;
    return parkBounds.intersects(tempLayer.getBounds());
}

// Parcs Nationaux
parcsLayer = L.geoJSON(null, {
    style: function(feature) {
        return {
            color: getParkColor(feature.properties.desig),
            fillColor: getParkColor(feature.properties.desig),
            weight: 1,
            fillOpacity: 0.6
        };
    },
    onEachFeature: function(feature, layer) {
        layer.on('click', function(e) {
            const nomParc = feature.properties.orig_name || feature.properties.name || "Aire protégée";
            var popup = L.popup()
                .setLatLng(e.latlng)
                .setContent(`<b>${nomParc}</b>`)
                .openOn(map);

            if (!allPrimatesGeoJSON || !allPrimatesGeoJSON.features) {
                popup.setContent(`<b>${nomParc}</b><br>Données primates non chargées`);
                return;
            }

            const matchingFeatures = allPrimatesGeoJSON.features.filter(f => intersectsBounds(layer, f));

            if (matchingFeatures.length === 0) {
                popup.setContent(`<b>${nomParc}</b><br>Aucune espèce recensée à proximité`);
            } else {
                let especes = [...new Set(matchingFeatures.map(f => f.properties.namefr || f.properties.scientific))];
                especes.sort();

                let content = `<b>${nomParc}</b><br><u>Espèces potentielles / proches (${especes.length}) :</u><br>`;
                content += `<div style="max-height:110px; overflow-y:auto; font-size:0.9em;">- ${especes.join('<br>- ')}</div>`;
                popup.setContent(content);
            }
        });
    }
}).addTo(map);

fetch(dataPaths.parcs)
    .then(r => r.json())
    .then(data => parcsLayer.addData(data))
    .catch(err => console.error("Erreur chargement parcs.json :", err));

// Légende Parcs
var legend = L.control({ position: 'bottomright' });
legend.onAdd = function (map) {
    var div = L.DomUtil.create('div', 'info legend');
    div.style.background = "white";
    div.style.padding = "10px";
    div.style.borderRadius = "5px";
    div.innerHTML = "<h4>Types de Parcs</h4>";
    for (var key in parkColors) {
        if (key !== 'default') {
            div.innerHTML += `<i style="background:${parkColors[key]}; width:15px; height:15px; display:inline-block; margin-right:5px;"></i> ${key}<br>`;
        }
    }
    return div;
};
legend.addTo(map);

// --- GESTION DES CHECKBOX (COUCHES) ---

document.getElementById('check-parcs').addEventListener('change', function(e) {
    if (e.target.checked) {
        parcsLayer.addTo(map);
        legend.addTo(map);
    } else {
        parcsLayer.remove();
        legend.remove();
    }
});

document.getElementById('check-districts').addEventListener('change', function(e) {
    if (e.target.checked) {
        if (!map.hasLayer(regionsLayer)) regionsLayer.addTo(map);
        if (!map.hasLayer(districtsLayer)) districtsLayer.addTo(map);
    } else {
        if (map.hasLayer(regionsLayer)) regionsLayer.remove();
        if (map.hasLayer(districtsLayer)) districtsLayer.remove();
    }
});

// --- LOGIQUE PRIMATES ---

const genreMapping = {
    "Allocebus": "Allocèbe", "Avahi": "Avahi", "Cheirogaleus": "Chirogale",
    "Daubentonia": "Aye-aye", "Eulemur": "Lémur", "Lemur": "Lémur",
    "Hapalemur": "Hapalémur", "Prolemur": "Hapalémur", "Indri": "Indri",
    "Lepilemur": "Lépilemur", "Microcebus": "Microcèbe", "Mirza": "Microcèbe",
    "Phaner": "Lémurien à fourche", "Propithecus": "Propithèque", "Varecia": "Vari"
};

function updateDropdown() {
    const select = document.getElementById("select-espece");
    select.innerHTML = '<option value="">-- Sélectionner --</option>';

    const checked = document.querySelectorAll('#uicn-filters input:checked');
    const allowed = Array.from(checked).map(cb => cb.value);

    const filtered = allEspecesData.filter(e => allowed.includes(e.statut));

    let groupes = {};
    filtered.forEach(e => {
        if (!groupes[e.groupe]) groupes[e.groupe] = [];
        groupes[e.groupe].push(e);
    });

    const ordreAffiche = [
        "Lémur", "Vari", "Hapalémur", "Indri", "Propithèque",
        "Avahi", "Aye-aye", "Lépilemur", "Microcèbe",
        "Chirogale", "Allocèbe", "Lémurien à fourche"
    ];

    Object.keys(groupes).sort((a, b) => {
        let indexA = ordreAffiche.indexOf(a);
        let indexB = ordreAffiche.indexOf(b);
        if (indexA === -1) indexA = 999;
        if (indexB === -1) indexB = 999;
        return indexA - indexB;
    }).forEach(groupe => {
        let optgroup = document.createElement("optgroup");
        optgroup.label = groupe;
        groupes[groupe].forEach(esp => {
            let option = document.createElement("option");
            option.value = esp.sci;
            option.text = `${esp.fr} (${esp.sci}) [${esp.statut}]`;
            optgroup.appendChild(option);
        });
        select.appendChild(optgroup);
    });
}

// Chargement unique du GeoJSON primates
fetch(dataPaths.primates)
    .then(r => r.json())
    .then(data => {
        allPrimatesGeoJSON = data;

        allEspecesData = (data.features || []).map(f => {
            let sci = f.properties.scientific;
            let genre = sci ? sci.split(" ")[0] : "";
            return {
                sci: sci,
                fr: f.properties.namefr,
                statut: f.properties.dimcate,
                groupe: genreMapping[genre] || "Autres"
            };
        });

        allEspecesData = allEspecesData.filter((v, i, a) => v.sci && a.findIndex(t => (t.sci === v.sci)) === i);
        allEspecesData.sort((a, b) => a.sci.localeCompare(b.sci));

        updateDropdown();
    })
    .catch(err => console.error("Erreur chargement primates.json :", err));

document.querySelectorAll('#uicn-filters input').forEach(cb => {
    cb.addEventListener('change', updateDropdown);
});

// --- FICHE INFO & WIKIPEDIA ---

function afficherFiche(props) {
    document.getElementById("info-default").style.display = "none";
    document.getElementById("info-content").style.display = "block";

    document.getElementById("espece-nom-fr").textContent = props.namefr || props.scientific;
    document.getElementById("espece-nom-sci").textContent = props.scientific;
    document.getElementById("espece-statut-text").textContent = `${props.redlistcat || ""} [${props.dimcate}]`;

    let color = getPrimateColor(props.dimcate);
    let badge = document.getElementById("espece-uicn-badge");
    badge.textContent = props.dimcate;
    badge.style.backgroundColor = color;
    document.querySelector(".statut-row").style.borderLeftColor = color;

    document.getElementById("espece-lien").href = `https://www.iucnredlist.org/species/${props.id_no}/${props.assessment}`;

    let img = document.getElementById("espece-img");
    img.src = "https://upload.wikimedia.org/wikipedia/commons/b/b1/Loading_icon.gif";

    function fetchWiki(nom) {
        let url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(nom)}&prop=pageimages&format=json&pithumbsize=400&redirects=1&origin=*`;

        fetch(url).then(r => r.json()).then(d => {
            let pages = d.query.pages;
            let pid = Object.keys(pages)[0];
            if (pid !== "-1" && pages[pid].thumbnail) {
                img.src = pages[pid].thumbnail.source;
            } else {
                img.src = "https://upload.wikimedia.org/wikipedia/commons/6/62/Lemur_Face.jpg";
            }
        });
    }
    fetchWiki(props.scientific);
}

// --- INTERACTION PRINCIPALE (CARTE) ---

document.getElementById("select-espece").addEventListener("change", function(e) {
    var nom = e.target.value;

    if (primateLayer) map.removeLayer(primateLayer);

    if (nom === "" || !allPrimatesGeoJSON) {
        document.getElementById("info-default").style.display = "block";
        document.getElementById("info-content").style.display = "none";
        return;
    }

    const filteredGeoJSON = {
        type: "FeatureCollection",
        features: (allPrimatesGeoJSON.features || []).filter(f => f.properties.scientific === nom)
    };

    primateLayer = L.geoJSON(filteredGeoJSON, {
        style: function(feature) {
            var c = getPrimateColor(feature.properties.dimcate);
            return { color: c, fillColor: c, weight: 2, fillOpacity: 0.5 };
        }
    }).addTo(map);

    if (primateLayer.getBounds().isValid()) {
        map.fitBounds(primateLayer.getBounds(), { padding: [50, 50], maxZoom: 9 });
    }

    if (filteredGeoJSON.features.length > 0) {
        afficherFiche(filteredGeoJSON.features[0].properties);
    }
});