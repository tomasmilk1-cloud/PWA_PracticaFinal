// app.js CORREGIDO
let mapa = null;
let mapaSeleccion = null;
let marcadorSeleccion = null;

let markersGroup = null;
let rutaPolyline = null;
let selectedIndexes = []; 

// --- Storage helpers
function obtenerContactos() {
    let data = localStorage.getItem("contactos");
    return data ? JSON.parse(data) : [];
}

function guardarContactos(lista) {
    localStorage.setItem("contactos", JSON.stringify(lista));
}

function agregarContacto(obj) {
    let lista = obtenerContactos();
    lista.push(obj);
    guardarContactos(lista);
}

function eliminarContacto(index) {
    let lista = obtenerContactos();
    lista.splice(index, 1);
    guardarContactos(lista);
}

// ruta storage
function guardarRuta(coordsArray) {
    localStorage.setItem("ruta", JSON.stringify(coordsArray));
}
function obtenerRuta() {
    let data = localStorage.getItem("ruta");
    return data ? JSON.parse(data) : null;
}
function borrarRutaStorage() {
    localStorage.removeItem("ruta");
}

// --- UI helpers
function actualizarContador() {
    $("#totalContactos").text("Total de contactos: " + obtenerContactos().length);
}

function crearItemCliente(cliente, i) {
    return `
    <li class="list-group-item cliente-item" 
        data-index="${i}"
        data-nombre="${cliente.nombre}"
        data-correo="${cliente.correo}"
        data-empresa="${cliente.empresa}"
        data-coordenadas='{"lat": ${cliente.lat}, "lng": ${cliente.lng}}'>
        
        <div class="form-check me-2">
            <input class="form-check-input select-ruta" type="checkbox" id="sel_${i}" data-index="${i}">
        </div>

        <div class="meta">
            <strong>${cliente.nombre}</strong><br>
            <small>Empresa: ${cliente.empresa}</small><br>
            <small class="text-muted">${cliente.correo}</small>
        </div>

        <button class="btn btn-danger btn-sm eliminar-contacto"> X </button>
    </li>`;
}

function cargarContactos() {
    let lista = obtenerContactos();
    $("#listaClientes").empty();

    lista.forEach((cliente, i) => {
        $("#listaClientes").append(crearItemCliente(cliente, i));
    });

    actualizarContador();
    actualizarMarkers();
}

// --- Mapa principal
function inicializarMapa() {
    if (mapa) return;

    mapa = L.map("mapa").setView([25.590556, -99.9902], 12);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(mapa);

    markersGroup = L.layerGroup().addTo(mapa);

    const rutaGuardada = obtenerRuta();
    if (rutaGuardada && rutaGuardada.length > 0) {
        dibujarRutaDesdeCoords(rutaGuardada);
    }
}

function actualizarMarkers() {
    if (!mapa) inicializarMapa();

    markersGroup.clearLayers();

    let lista = obtenerContactos();
    lista.forEach((cliente) => {
        const lat = parseFloat(cliente.lat);
        const lng = parseFloat(cliente.lng);
        if (isNaN(lat) || isNaN(lng)) return;

        const marker = L.marker([lat, lng]);
        marker.bindPopup(`
            <strong>${cliente.nombre}</strong><br>
            Correo: ${cliente.correo}<br>
            Empresa: ${cliente.empresa}
        `);
        marker.on("click", function () { marker.openPopup(); });
        marker.addTo(markersGroup);
    });
}

// --- CENTRAR CLIENTE EN MAPA (corregido para NO interferir con el checkbox)
$(document).on("click", ".cliente-item", function (e) {

    if ($(e.target).is("input")) return; // checkbox
    if ($(e.target).is("button")) return; // botón eliminar

    let coords = $(this).data("coordenadas");
    let nombre = $(this).data("nombre");
    let correo = $(this).data("correo");
    let empresa = $(this).data("empresa");

    if (mapa) {
        mapa.setView([coords.lat, coords.lng], 14);
        L.popup()
            .setLatLng([coords.lat, coords.lng])
            .setContent(`<strong>${nombre}</strong><br>Correo: ${correo}<br>Empresa: ${empresa}`)
            .openOn(mapa);
    }
});

// eliminar contacto
$(document).on("click", ".eliminar-contacto", function (e) {
    e.stopPropagation();

    if (!confirm("¿Eliminar este contacto?")) return;

    let index = $(this).closest("li").data("index");

    eliminarContacto(index);

    selectedIndexes = selectedIndexes.filter(i => i !== index);

    cargarContactos();

    const ruta = obtenerRuta();
    if (ruta) borrarRuta();
});

$("#btnVaciar").click(function () {
    if (!confirm("¿Seguro que deseas eliminar todos los contactos?")) return;

    localStorage.removeItem("contactos");
    cargarContactos();
    if (mapa) mapa.setView([25.590556, -99.9902], 12);
    if (markersGroup) markersGroup.clearLayers();
    borrarRuta();
});

// --- SELECCIÓN EN ORDEN REAL
$(document).on("change", ".select-ruta", function () {
    const idx = parseInt($(this).data("index"), 10);

    if ($(this).is(":checked")) {
        // si ya existe, lo removemos primero para evitar duplicados accidentales
        selectedIndexes = selectedIndexes.filter(i => i !== idx);
        selectedIndexes.push(idx); // **orden REAL de clics**
        $(this).closest("li").addClass("selected");
    } else {
        selectedIndexes = selectedIndexes.filter(i => i !== idx);
        $(this).closest("li").removeClass("selected");
    }
});

// --- Ajustar mapa
$("#btnAjustarMapa").click(function () {
    if (!mapa) inicializarMapa();
    const groupBounds = markersGroup.getBounds();
    if (groupBounds.isValid()) mapa.fitBounds(groupBounds.pad(0.2));
    else mapa.setView([25.590556, -99.9902], 12);
});

// --- Rutas
function dibujarRutaDesdeCoords(coordsArray) {
    if (!mapa) inicializarMapa();

    if (rutaPolyline) {
        mapa.removeLayer(rutaPolyline);
        rutaPolyline = null;
    }

    if (!coordsArray || coordsArray.length < 2) {
        actualizarDistanciaTotal(0);
        return;
    }

    const latlngs = coordsArray.map(c => [parseFloat(c.lat), parseFloat(c.lng)]);
    rutaPolyline = L.polyline(latlngs, { weight: 5 }).addTo(mapa);
    mapa.fitBounds(rutaPolyline.getBounds().pad(0.2));

    const distanciaKm = calcularDistanciaTotal(coordsArray);
    actualizarDistanciaTotal(distanciaKm);
}

function calcularDistanciaTotal(coordsArray) {
    let totalM = 0;
    for (let i = 0; i < coordsArray.length - 1; i++) {
        const a = L.latLng(parseFloat(coordsArray[i].lat), parseFloat(coordsArray[i].lng));
        const b = L.latLng(parseFloat(coordsArray[i + 1].lat), parseFloat(coordsArray[i + 1].lng));
        totalM += a.distanceTo(b);
    }
    return (totalM / 1000);
}

function actualizarDistanciaTotal(km) {
    $("#distanciaTotal").text(km.toFixed(2));
}

// --- Trazar ruta usando selectedIndexes EN ORDEN REAL
$("#btnTrazarRuta").click(function () {
    const lista = obtenerContactos();

    if (selectedIndexes.length < 2) {
        alert("Selecciona al menos 2 clientes para trazar la ruta.");
        return;
    }

    // Construir coords respetando el orden de selectedIndexes
    const coords = selectedIndexes.map(i => {
        const c = lista[i];
        return { lat: parseFloat(c.lat), lng: parseFloat(c.lng) };
    });

    dibujarRutaDesdeCoords(coords);
    guardarRuta(coords);
});

// --- Limpiar ruta
function borrarRuta() {
    if (rutaPolyline && mapa) {
        mapa.removeLayer(rutaPolyline);
        rutaPolyline = null;
    }
    borrarRutaStorage();
    selectedIndexes = [];
    $(".select-ruta").prop("checked", false);
    $(".cliente-item").removeClass("selected");
    actualizarDistanciaTotal(0);
}

$("#btnLimpiarRuta").click(function () {
    if (!confirm("¿Limpiar la ruta trazada?")) return;
    borrarRuta();
});

// --- Modal agregar contacto y mapa de selección
document.getElementById("modalAgregar").addEventListener("shown.bs.modal", function () {
    if (!mapaSeleccion) {
        mapaSeleccion = L.map("mapaSeleccion").setView([25.590556, -99.9902], 12);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19
        }).addTo(mapaSeleccion);

        mapaSeleccion.on("click", function (e) {
            let lat = e.latlng.lat.toFixed(6);
            let lng = e.latlng.lng.toFixed(6);

            $("#latCliente").val(lat);
            $("#lngCliente").val(lng);

            if (marcadorSeleccion) marcadorSeleccion.remove();

            marcadorSeleccion = L.marker([lat, lng]).addTo(mapaSeleccion);
        });
    }

    setTimeout(() => mapaSeleccion.invalidateSize(), 200);
});

document.getElementById("modalAgregar").addEventListener("hidden.bs.modal", function () {
    if (marcadorSeleccion) {
        marcadorSeleccion.remove();
        marcadorSeleccion = null;
    }
    $("#latCliente, #lngCliente, #nombreCliente, #correoCliente, #empresaCliente").val("");
});

// agregar nuevo contacto
$("#btnAgregar").click(function () {
    let nombre = $("#nombreCliente").val().trim();
    let correo = $("#correoCliente").val().trim();
    let empresa = $("#empresaCliente").val().trim();
    let lat = $("#latCliente").val().trim();
    let lng = $("#lngCliente").val().trim();

    if (!nombre || !correo || !empresa || !lat || !lng) {
        alert("Completa todos los campos");
        return;
    }

    agregarContacto({
        nombre,
        correo,
        empresa,
        lat,
        lng
    });

    cargarContactos();

    $("#nombreCliente, #correoCliente, #empresaCliente, #latCliente, #lngCliente").val("");
    bootstrap.Modal.getInstance(document.getElementById("modalAgregar")).hide();

    actualizarMarkers();
});

// --- On load
$(function () {
    inicializarMapa();
    cargarContactos();
    actualizarMarkers();

    const ruta = obtenerRuta();
    if (ruta && ruta.length > 0) {
        dibujarRutaDesdeCoords(ruta);

        // intentar marcar checkboxes según coordenadas (match aproximado)
        const lista = obtenerContactos();
        if (lista.length > 0) {
            ruta.forEach(coord => {
                for (let i = 0; i < lista.length; i++) {
                    const c = lista[i];
                    if (Math.abs(parseFloat(c.lat) - parseFloat(coord.lat)) < 0.0005 &&
                        Math.abs(parseFloat(c.lng) - parseFloat(coord.lng)) < 0.0005) {
                        // añadimos solo si no existe para respetar orden de la ruta guardada
                        if (!selectedIndexes.includes(i)) selectedIndexes.push(i);
                    }
                }
            });
            selectedIndexes.forEach(i => $(`#sel_${i}`).prop("checked", true).closest("li").addClass("selected"));
        }
    }
});